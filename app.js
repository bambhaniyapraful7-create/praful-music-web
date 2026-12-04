/* =========================================================
   PRAFUL BAMBHANIYA KI MUSIC WEB
   CLEAN COMPLETE APP.JS
   SEARCH • PLAYER • QUEUE • RADIO
   NEXT • PREVIOUS • SHUFFLE • REPEAT
   TRENDING • LYRICS • VOICE • PWA INSTALL
========================================================= */

(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  const form = $("searchForm");
  const input = $("searchInput");
  const results = $("results");
  const statusBox = $("status");
  const playerFrame = $("player");
  const placeholder = $("playerPlaceholder");

  const API_KEY = window.PRAFUL_CONFIG?.YOUTUBE_API_KEY;

  if (!form || !input || !results || !statusBox || !playerFrame) {
    console.error("PRAFUL MUSIC: Required HTML elements missing.");
    return;
  }

  // ---------------------------------------------------------
  // STATE
  // ---------------------------------------------------------

  let currentResults = [];
  let playbackQueue = [];
  let currentIndex = 0;

  let shuffleMode = false;
  let repeatMode = false;
  let radioMode = false;
  let radioLoading = false;

  let ytPlayer = null;
  let playerReady = false;
  let pendingVideoId = null;
  let searchRequestNumber = 0;
  let deferredInstallPrompt = null;
  let voiceRecognition = null;

  // ---------------------------------------------------------
  // HELPERS
  // ---------------------------------------------------------

  function setStatus(message) {
    statusBox.textContent = message;
  }

  function makeButton(symbol, title, action) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = symbol;
    button.title = title;
    button.setAttribute("aria-label", title);
    button.addEventListener("click", action);
    return button;
  }

  function getThumbnail(song) {
    return song.thumbnail ||
      `https://i.ytimg.com/vi/${encodeURIComponent(song.videoId)}/mqdefault.jpg`;
  }

  function getCurrentSong() {
    return playbackQueue[currentIndex] || null;
  }

  function uniqueSongs(songs) {
    const seen = new Set();

    return songs.filter(song => {
      if (!song?.videoId || seen.has(song.videoId)) return false;
      seen.add(song.videoId);
      return true;
    });
  }

  function durationSeconds(duration) {
    const match = String(duration || "").match(
      /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/
    );

    if (!match) return 0;

    return Number(match[1] || 0) * 3600 +
      Number(match[2] || 0) * 60 +
      Number(match[3] || 0);
  }

  // ---------------------------------------------------------
  // REMOVE OLD FEATURE SECTIONS FROM HTML
  // ---------------------------------------------------------

  function removeOldSections() {
    [
      "playlistResults",
      "favoriteResults",
      "historyResults"
    ].forEach(id => {
      const element = $(id);
      if (element) {
        const section = element.closest("section");
        if (section) section.remove();
        else element.remove();
      }
    });

    [
      "topTenSection",
      "extraMusicFeatures",
      "shareVoiceAppSection",
      "smartPlaylistResults",
      "statisticsResults"
    ].forEach(id => {
      $(id)?.remove();
    });
  }

  // ---------------------------------------------------------
  // YOUTUBE IFRAME PLAYER
  // ---------------------------------------------------------

  function loadYouTubeAPI() {
    if (window.YT && window.YT.Player) {
      createYouTubePlayer();
      return;
    }

    // Callback must be registered BEFORE the API script is inserted.
    if (!window.prafulYTCallbackSet) {
      window.prafulYTCallbackSet = true;
      const previousCallback = window.onYouTubeIframeAPIReady;

      window.onYouTubeIframeAPIReady = () => {
        if (typeof previousCallback === "function") {
          try {
            previousCallback();
          } catch (error) {
            console.warn("Previous YouTube API callback failed:", error);
          }
        }
        createYouTubePlayer();
      };
    }

    if (!$("youtubeIframeAPI")) {
      const script = document.createElement("script");
      script.id = "youtubeIframeAPI";
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () => {
        setStatus("YouTube Player API load nahi hui. Page refresh karke try karein.");
      };
      document.head.appendChild(script);
    }
  }

  function createYouTubePlayer() {
    if (ytPlayer || !window.YT || !window.YT.Player) return;

    try {
      ytPlayer = new window.YT.Player("player", {
        playerVars: {
          autoplay: 1,
          playsinline: 1,
          rel: 0,
          enablejsapi: 1,
          origin: window.location.origin
        },
        events: {
          onReady: () => {
            playerReady = true;

            if (pendingVideoId) {
              ytPlayer.loadVideoById(pendingVideoId);
            }
          },

          onStateChange: event => {
            if (event.data === window.YT.PlayerState.ENDED) {
              handleSongEnded();
            }
          },

          onError: event => {
            console.error("YouTube Player Error:", event.data);

            const messages = {
              2: "Video ID galat hai.",
              5: "YouTube HTML5 player error.",
              100: "Video unavailable, private ya delete ho chuka hai.",
              101: "Video owner ne embedding band ki hai.",
              150: "Video owner ne embedding band ki hai.",
              153: "YouTube ko referrer nahi mila. Website HTTPS par kholein."
            };

            setStatus("❌ " + (messages[event.data] ||
              "Video play nahi hua. Agla gaana try karein."));

            // Embedding-disabled videos cannot be played in an embedded player.
            if (
              (playbackQueue.length > 1 || radioMode) &&
              [100, 101, 150].includes(event.data)
            ) {
              playNextSong();
            }
          }
        }
      });
    } catch (error) {
      console.error("YouTube Player create error:", error);
      ytPlayer = null;
      playerReady = false;
      setStatus("YouTube Player load nahi ho saka. HTML mein #player element check karein.");
    }
  }

  // ---------------------------------------------------------
  // PLAY SONG
  // ---------------------------------------------------------

  function playSong(song, queue = null, index = 0) {
    if (!song?.videoId) return;

    if (queue?.length) {
      playbackQueue = [...queue];
      currentIndex = Math.max(
        0,
        Math.min(index, playbackQueue.length - 1)
      );
    } else {
      playbackQueue = [song];
      currentIndex = 0;
    }

    pendingVideoId = song.videoId;

    playerFrame.hidden = false;
    playerFrame.style.display = "block";

    if (placeholder) {
      placeholder.hidden = true;
      placeholder.style.display = "none";
    }

    loadYouTubeAPI();

    // Player ready hone ke baad hi video load karein.
    // Agar player abhi load ho raha hai, pendingVideoId onReady mein chalega.
    if (playerReady && ytPlayer?.loadVideoById) {
      ytPlayer.loadVideoById(song.videoId);
    }

    renderQueue();
    updateNowPlaying();

    setStatus("▶ " + song.title);

    document.querySelector(".player-section")?.scrollIntoView({
      behavior: "smooth",
      block: "center"
    });
  }

  function updateNowPlaying() {
    const box = $("nowPlayingTitle");
    const song = getCurrentSong();

    if (box) {
      box.textContent = song
        ? "♫ " + song.title
        : "♫ Nothing playing";
    }
  }

  // ---------------------------------------------------------
  // NEXT / PREVIOUS / REPEAT
  // ---------------------------------------------------------

  function playNextSong() {
    if (!playbackQueue.length) {
      setStatus("Queue khaali hai.");
      return;
    }

    if (shuffleMode && playbackQueue.length > 1) {
      let next = currentIndex;

      while (next === currentIndex) {
        next = Math.floor(Math.random() * playbackQueue.length);
      }

      currentIndex = next;
    } else {
      currentIndex++;

      if (currentIndex >= playbackQueue.length) {
        if (radioMode) {
          loadRadioSongs();
          return;
        }

        currentIndex = 0;
      }
    }

    playSong(
      playbackQueue[currentIndex],
      playbackQueue,
      currentIndex
    );
  }

  function playPreviousSong() {
    if (!playbackQueue.length) {
      setStatus("Queue khaali hai.");
      return;
    }

    if (
      ytPlayer?.getCurrentTime &&
      ytPlayer.getCurrentTime() > 3
    ) {
      ytPlayer.seekTo(0, true);
      return;
    }

    currentIndex--;

    if (currentIndex < 0) {
      currentIndex = playbackQueue.length - 1;
    }

    playSong(
      playbackQueue[currentIndex],
      playbackQueue,
      currentIndex
    );
  }

  function handleSongEnded() {
    if (repeatMode) {
      ytPlayer?.seekTo(0, true);
      ytPlayer?.playVideo();
      return;
    }

    if (playbackQueue.length > 1 || radioMode) {
      playNextSong();
    } else {
      setStatus("Gaana khatam ho gaya.");
    }
  }

  // ---------------------------------------------------------
  // QUEUE
  // ---------------------------------------------------------

  function addToQueue(song) {
    if (!song?.videoId) return;

    if (playbackQueue.some(x => x.videoId === song.videoId)) {
      setStatus("Gaana queue mein pehle se hai.");
      return;
    }

    playbackQueue.push(song);
    renderQueue();
    setStatus("➕ Queue mein add ho gaya.");
  }

  function removeFromQueue(index) {
    if (index === currentIndex) {
      setStatus("Playing song ko pehle change karein.");
      return;
    }

    playbackQueue.splice(index, 1);

    if (index < currentIndex) {
      currentIndex--;
    }

    renderQueue();
    updateNowPlaying();
  }

  function renderQueue() {
    const box = $("queueResults");
    if (!box) return;

    box.replaceChildren();

    if (!playbackQueue.length) {
      box.textContent = "♫ Queue khaali hai. Gaane add karein.";
      return;
    }

    playbackQueue.forEach((song, index) => {
      const row = document.createElement("div");
      row.className = "queue-item";

      const image = document.createElement("img");
      image.src = getThumbnail(song);
      image.alt = song.title || "Song";
      image.loading = "lazy";

      const title = document.createElement("span");
      title.textContent =
        (index === currentIndex ? "▶ " : "") +
        (song.title || "Unknown Song");

      const play = makeButton("▶", "Play", () => {
        playSong(song, playbackQueue, index);
      });

      const remove = makeButton("✕", "Remove", () => {
        removeFromQueue(index);
      });

      row.append(image, title, play, remove);
      box.appendChild(row);
    });
  }

  // ---------------------------------------------------------
  // SONG CARDS
  // ---------------------------------------------------------

  function createCard(song, queue, index) {
    const card = document.createElement("article");
    card.className = "video-card";

    const image = document.createElement("img");
    image.src = getThumbnail(song);
    image.alt = song.title || "Song";
    image.loading = "lazy";

    const info = document.createElement("div");
    info.className = "info";

    const heading = document.createElement("h3");
    heading.textContent = song.title || "Unknown Song";

    const channel = document.createElement("p");
    channel.textContent = song.channel || "";

    const buttons = document.createElement("div");
    buttons.className = "card-buttons";

    buttons.append(
      makeButton("▶", "Play", () => {
        playSong(song, queue || [song], index || 0);
      }),
      makeButton("⏭", "Add to Queue", () => {
        addToQueue(song);
      })
    );

    info.append(heading, channel, buttons);
    card.append(image, info);

    return card;
  }

  function renderSearchResults(songs) {
    results.replaceChildren();

    if (!songs.length) {
      results.textContent = "Koi result nahi mila.";
      return;
    }

    songs.forEach((song, index) => {
      results.appendChild(createCard(song, songs, index));
    });
  }

  // ---------------------------------------------------------
  // YOUTUBE SEARCH
  // ---------------------------------------------------------

  async function fetchSongs(query, maxResults = 25) {
    if (
      !API_KEY ||
      API_KEY === "PASTE_YOUR_NEW_API_KEY_HERE"
    ) {
      throw new Error("config.js mein YouTube API key check karein.");
    }

    const searchURL = new URL(
      "https://www.googleapis.com/youtube/v3/search"
    );

    searchURL.search = new URLSearchParams({
      part: "snippet",
      type: "video",
      maxResults: String(maxResults),
      safeSearch: "strict",
      regionCode: "IN",
      relevanceLanguage: "hi",
      q: query,
      key: API_KEY
    }).toString();

    const response = await fetch(searchURL);
    const data = await response.json();

    if (!response.ok) {
      const reason = data.error?.errors?.[0]?.reason || "";

      if (reason === "quotaExceeded") {
        throw new Error("YouTube API quota khatam ho gayi.");
      }

      if (reason === "keyInvalid") {
        throw new Error("YouTube API key invalid hai.");
      }

      if (reason === "accessNotConfigured") {
        throw new Error("YouTube Data API v3 enable nahi hai.");
      }

      throw new Error(data.error?.message || "Search failed.");
    }

    const items = data.items || [];
    const ids = items.map(item => item.id?.videoId).filter(Boolean);

    if (!ids.length) return [];

    const detailsURL = new URL(
      "https://www.googleapis.com/youtube/v3/videos"
    );

    detailsURL.search = new URLSearchParams({
      part: "contentDetails",
      id: ids.join(","),
      key: API_KEY
    }).toString();

    const detailsResponse = await fetch(detailsURL);
    const details = await detailsResponse.json();

    if (!detailsResponse.ok) {
      throw new Error(
        details.error?.message || "Duration check failed."
      );
    }

    const durations = new Map(
      (details.items || []).map(video => [
        video.id,
        durationSeconds(video.contentDetails?.duration)
      ])
    );

    return items
      .filter(item => {
        const id = item.id?.videoId;
        return id && (durations.get(id) || 0) >= 120;
      })
      .map(item => ({
        videoId: item.id.videoId,
        title: item.snippet?.title || "Unknown Song",
        channel: item.snippet?.channelTitle || "",
        thumbnail:
          item.snippet?.thumbnails?.medium?.url ||
          item.snippet?.thumbnails?.default?.url ||
          ""
      }));
  }

  async function searchSongs(query) {
    query = String(query || "").trim();

    if (!query) {
      setStatus("Gaane ka naam likhein.");
      return;
    }

    const requestNumber = ++searchRequestNumber;

    setStatus("🔍 Gaane search ho rahe hain...");
    results.replaceChildren();

    try {
      const songs = await fetchSongs(query);

      if (requestNumber !== searchRequestNumber) return;

      currentResults = songs;
      renderSearchResults(songs);

      setStatus(
        songs.length
          ? `✅ ${songs.length} gaane mile.`
          : "2 minute se bade gaane nahi mile."
      );

    } catch (error) {
      if (requestNumber !== searchRequestNumber) return;

      console.error("PRAFUL MUSIC SEARCH ERROR:", error);
      currentResults = [];
      results.replaceChildren();
      setStatus("❌ Search error: " + error.message);
    }
  }

  // ---------------------------------------------------------
  // RADIO
  // ---------------------------------------------------------

  async function loadRadioSongs() {
    if (radioLoading || !API_KEY) return;

    radioLoading = true;
    setStatus("📻 Radio naye gaane search kar raha hai...");

    try {
      const query = input.value.trim() || "Hindi hit songs";
      const songs = await fetchSongs(query + " songs", 25);

      const currentId = getCurrentSong()?.videoId;
      const newSongs = uniqueSongs(songs)
        .filter(song => song.videoId !== currentId);

      if (!newSongs.length) {
        radioMode = false;
        updateMusicButtons();
        setStatus("Radio ke liye naye gaane nahi mile.");
        return;
      }

      playbackQueue = newSongs;
      currentIndex = 0;

      playSong(newSongs[0], newSongs, 0);
      setStatus("📻 Radio Mode ON.");

    } catch (error) {
      console.error(error);
      radioMode = false;
      updateMusicButtons();
      setStatus("Radio error: " + error.message);

    } finally {
      radioLoading = false;
    }
  }

  // ---------------------------------------------------------
  // MUSIC BUTTONS
  // ---------------------------------------------------------

  function updateMusicButtons() {
    const states = [
      ["shuffleBtn", shuffleMode, "🔀"],
      ["repeatBtn", repeatMode, "🔁"],
      ["radioBtn", radioMode, "📻"]
    ];

    states.forEach(([id, active, symbol]) => {
      const button = $(id);
      if (!button) return;

      button.textContent = active ? symbol + " ON" : symbol + " OFF";
      button.classList.toggle("active", active);
    });
  }

  // ---------------------------------------------------------
  // TRENDING AND LYRICS
  // ---------------------------------------------------------

  function findLyrics() {
    const song = getCurrentSong() || currentResults[0];

    if (!song) {
      setStatus("Pehle gaana search karein.");
      return;
    }

    const query = encodeURIComponent(
      `${song.title} ${song.channel || ""} lyrics`
    );

    window.open(
      `https://www.google.com/search?q=${query}`,
      "_blank",
      "noopener"
    );
  }

  // ---------------------------------------------------------
  // VOICE SEARCH
  // ---------------------------------------------------------

  function startVoiceSearch() {
    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setStatus("Is browser mein Voice Search support nahi hai.");
      return;
    }

    if (voiceRecognition) {
      voiceRecognition.stop();
      voiceRecognition = null;
    }

    voiceRecognition = new SpeechRecognition();
    voiceRecognition.lang = "hi-IN";
    voiceRecognition.interimResults = false;

    voiceRecognition.onstart = () => {
      setStatus("🎙 Bolna shuru karein...");
    };

    voiceRecognition.onresult = event => {
      const spokenText = event.results[0][0].transcript;
      input.value = spokenText;
      searchSongs(spokenText);
    };

    voiceRecognition.onerror = () => {
      setStatus("Voice Search error. Microphone permission check karein.");
    };

    voiceRecognition.onend = () => {
      voiceRecognition = null;
    };

    try {
      voiceRecognition.start();
    } catch (error) {
      console.error(error);
      setStatus("Voice Search start nahi ho saka.");
    }
  }

  // ---------------------------------------------------------
  // PWA INSTALL
  // ---------------------------------------------------------

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    deferredInstallPrompt = event;

    const button = $("installAppBtn");
    if (button) button.hidden = false;
  });

  async function installApp() {
    if (!deferredInstallPrompt) {
      setStatus("Chrome menu ⋮ se Install app try karein.");
      return;
    }

    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
  }

  // ---------------------------------------------------------
  // MUSIC CONTROL SECTION
  // ---------------------------------------------------------

  function addMusicControls() {
    if ($("extraMusicControls")) return;

    const panel = document.createElement("section");
    panel.id = "extraMusicControls";
    panel.className = "library-section";

    panel.innerHTML = `
      <div class="section-heading">
        <div>
          <p class="eyebrow">PRAFUL MUSIC PLAYER</p>
          <h2>🎛 MUSIC CONTROL</h2>
        </div>
      </div>

      <p id="nowPlayingTitle">♫ Nothing playing</p>

      <div class="card-buttons feature-buttons">
        <button id="radioBtn" title="Radio">📻 OFF</button>
        <button id="previousBtn" title="Previous">⏮</button>
        <button id="nextBtn" title="Next">⏭</button>
        <button id="shuffleBtn" title="Shuffle">🔀 OFF</button>
        <button id="repeatBtn" title="Repeat">🔁 OFF</button>
        <button id="lyricsBtn" title="Lyrics">🎤</button>
        <button id="trendingBtn" title="Trending">🔥</button>
      </div>
    `;

    const playerSection = document.querySelector(".player-section");

    if (playerSection) {
      playerSection.insertAdjacentElement("afterend", panel);
    } else {
      document.querySelector("main")?.prepend(panel);
    }

    addQueueSection();
    addVoiceInstallSection();
    addFeatureStyles();
  }

  // ---------------------------------------------------------
  // QUEUE SECTION AFTER DISCOVER
  // ---------------------------------------------------------

  function addQueueSection() {
    if ($("queueSection")) return;

    const queue = document.createElement("section");
    queue.id = "queueSection";
    queue.className = "library-section";

    queue.innerHTML = `
      <div class="section-heading">
        <div>
          <p class="eyebrow">UP NEXT</p>
          <h2>📂 QUEUE</h2>
        </div>
      </div>
      <div id="queueResults" class="results"></div>
    `;

    const discover = $("discoverMusicSection");

    if (discover) {
      discover.insertAdjacentElement("afterend", queue);
    } else {
      $("extraMusicControls")?.insertAdjacentElement("afterend", queue);
    }
  }

  // ---------------------------------------------------------
  // VOICE / APP AT END
  // ---------------------------------------------------------

  function addVoiceInstallSection() {
    if ($("voiceInstallSection")) return;

    const section = document.createElement("section");
    section.id = "voiceInstallSection";
    section.className = "library-section";

    section.innerHTML = `
      <div class="section-heading">
        <div>
          <p class="eyebrow">PRAFUL MUSIC</p>
          <h2>🎙 VOICE / APP</h2>
        </div>
      </div>

      <div class="card-buttons feature-buttons">
        <button id="voiceSearchBtn" title="Voice Search">🎙</button>
        <button id="installAppBtn" title="Install App" hidden>📱</button>
      </div>
    `;

    const footer = document.querySelector("footer");

    if (footer) {
      footer.insertAdjacentElement("beforebegin", section);
    } else {
      document.querySelector("main")?.appendChild(section);
    }

    $("voiceSearchBtn")?.addEventListener("click", startVoiceSearch);
    $("installAppBtn")?.addEventListener("click", installApp);
  }

  // ---------------------------------------------------------
  // STYLES
  // ---------------------------------------------------------

  function addFeatureStyles() {
    if ($("prafulNewStyles")) return;

    const style = document.createElement("style");
    style.id = "prafulNewStyles";

    style.textContent = `
      #queueResults .queue-item {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px;
        margin: 10px 0;
        border-radius: 14px;
        background: rgba(255,255,255,.08);
        min-width: 0;
      }

      #queueResults .queue-item img {
        width: 84px;
        height: 58px;
        object-fit: cover;
        border-radius: 9px;
        flex-shrink: 0;
      }

      #queueResults .queue-item span {
        flex: 1;
        min-width: 0;
        overflow-wrap: anywhere;
      }

      #queueResults .queue-item button {
        flex-shrink: 0;
      }

      .feature-buttons {
        display: flex;
        flex-wrap: wrap;
        gap: 9px;
      }

      .feature-buttons button {
        min-width: 42px;
      }

      @media (max-width: 480px) {
        #queueResults .queue-item {
          gap: 7px;
          padding: 8px;
        }

        #queueResults .queue-item img {
          width: 68px;
          height: 50px;
        }
      }
    `;

    document.head.appendChild(style);
  }

  // ---------------------------------------------------------
  // EVENT LISTENERS
  // ---------------------------------------------------------

  form.addEventListener("submit", event => {
    event.preventDefault();
    searchSongs(input.value);
  });

  document.querySelectorAll("[data-query]").forEach(button => {
    button.addEventListener("click", () => {
      input.value = button.dataset.query || "";
      searchSongs(input.value);
    });
  });

  // ---------------------------------------------------------
  // INITIALIZE
  // ---------------------------------------------------------

  function initialize() {
    playerFrame.hidden = true;
    playerFrame.style.display = "none";

    removeOldSections();
    addMusicControls();

    $("shuffleBtn")?.addEventListener("click", () => {
      shuffleMode = !shuffleMode;
      updateMusicButtons();
      setStatus(shuffleMode ? "Shuffle ON." : "Shuffle OFF.");
    });

    $("repeatBtn")?.addEventListener("click", () => {
      repeatMode = !repeatMode;
      updateMusicButtons();
      setStatus(repeatMode ? "Repeat ON." : "Repeat OFF.");
    });

    $("radioBtn")?.addEventListener("click", () => {
      radioMode = !radioMode;
      updateMusicButtons();

      if (radioMode) {
        loadRadioSongs();
      } else {
        setStatus("Radio OFF.");
      }
    });

    $("nextBtn")?.addEventListener("click", playNextSong);
    $("previousBtn")?.addEventListener("click", playPreviousSong);

    $("lyricsBtn")?.addEventListener("click", findLyrics);

    $("trendingBtn")?.addEventListener("click", () => {
      input.value = "trending Hindi songs";
      searchSongs(input.value);
    });

    renderQueue();
    updateMusicButtons();
    updateNowPlaying();

    loadYouTubeAPI();

    setStatus("🔍 Gaana search karne ke liye upar likhein.");
  }

  initialize();

})();
