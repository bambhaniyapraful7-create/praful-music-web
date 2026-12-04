
/* =========================================================
   PRAFUL MUSIC WEB
   PLAYER FIXED VERSION
   SEARCH • PLAYER • QUEUE • RADIO
   NEXT • PREVIOUS • SHUFFLE • REPEAT
========================================================= */

(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  const form = $("searchForm");
  const input = $("searchInput");
  const results = $("results");
  const statusBox = $("status");
  const playerElement = $("player");
  const placeholder = $("playerPlaceholder");

  const API_KEY = window.PRAFUL_CONFIG?.YOUTUBE_API_KEY;

  if (!form || !input || !results || !statusBox || !playerElement) {
    console.error("PRAFUL MUSIC: Required HTML elements missing.");
    return;
  }

  let playbackQueue = [];
  let currentIndex = 0;
  let currentResults = [];

  let shuffleMode = false;
  let repeatMode = false;
  let radioMode = false;
  let radioLoading = false;

  let ytPlayer = null;
  let playerReady = false;
  let pendingVideoId = null;
  let searchRequestNumber = 0;
  let voiceRecognition = null;
  let deferredInstallPrompt = null;

  function setStatus(message) {
    statusBox.textContent = message;
  }

  function getCurrentSong() {
    return playbackQueue[currentIndex] || null;
  }

  function getThumbnail(song) {
    return song.thumbnail ||
      `https://i.ytimg.com/vi/${encodeURIComponent(song.videoId)}/mqdefault.jpg`;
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

  function makeButton(symbol, title, action) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = symbol;
    button.title = title;
    button.setAttribute("aria-label", title);
    button.addEventListener("click", action);
    return button;
  }

  // YOUTUBE API

  function loadYouTubeAPI() {
    if (window.YT && window.YT.Player) {
      createYouTubePlayer();
      return;
    }

    if (!window.prafulYTCallbackSet) {
      window.prafulYTCallbackSet = true;

      const previousCallback = window.onYouTubeIframeAPIReady;

      window.onYouTubeIframeAPIReady = () => {
        if (typeof previousCallback === "function") {
          try {
            previousCallback();
          } catch (error) {
            console.warn(error);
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
        setStatus("❌ YouTube Player API load nahi hui.");
      };

      document.head.appendChild(script);
    }
  }

  function createYouTubePlayer() {
    if (ytPlayer || !window.YT || !window.YT.Player) return;

    try {
      ytPlayer = new YT.Player("player", {
        width: "100%",
        height: "100%",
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
            setStatus("✅ YouTube Player Ready.");

            if (pendingVideoId) {
              ytPlayer.loadVideoById(pendingVideoId);
            }
          },

          onStateChange: event => {
            if (
              window.YT &&
              event.data === YT.PlayerState.ENDED
            ) {
              handleSongEnded();
            }
          },

          onError: event => {
            const messages = {
              2: "Video ID galat hai.",
              5: "YouTube HTML5 player error.",
              100: "Video private, unavailable ya delete ho chuka hai.",
              101: "Video owner ne embedding band ki hai.",
              150: "Video owner ne embedding band ki hai.",
              153: "YouTube ko referrer nahi mila."
            };

            setStatus(
              "❌ " +
              (messages[event.data] || "YouTube playback error: " + event.data)
            );

            console.error("YouTube Error:", event.data);

            if (
              playbackQueue.length > 1 &&
              [100, 101, 150].includes(event.data)
            ) {
              playNextSong();
            }
          }
        }
      });
    } catch (error) {
      console.error(error);
      ytPlayer = null;
      playerReady = false;
      setStatus("❌ Player create nahi hua. HTML player check karein.");
    }
  }

  // PLAY SONG

  function playSong(song, queue = null, index = 0) {
    if (!song || !song.videoId) return;

    if (queue && queue.length) {
      playbackQueue = [...queue];
      currentIndex = Math.max(0, Math.min(index, queue.length - 1));
    } else {
      playbackQueue = [song];
      currentIndex = 0;
    }

    pendingVideoId = song.videoId;

    playerElement.hidden = false;
    playerElement.style.display = "block";
    playerElement.style.width = "100%";
    playerElement.style.aspectRatio = "16 / 9";

    if (placeholder) {
      placeholder.hidden = true;
      placeholder.style.display = "none";
    }

    loadYouTubeAPI();

    if (playerReady && ytPlayer) {
      ytPlayer.loadVideoById(song.videoId);
    }

    renderQueue();
    updateNowPlaying();

    setStatus("▶ Loading: " + song.title);

    document.querySelector(".player-section")?.scrollIntoView({
      behavior: "smooth",
      block: "center"
    });
  }

  function updateNowPlaying() {
    const box = $("nowPlayingTitle");
    const song = getCurrentSong();

    if (box) {
      box.textContent = song ? "♫ " + song.title : "♫ Nothing playing";
    }
  }

  // NEXT / PREVIOUS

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

    playSong(playbackQueue[currentIndex], playbackQueue, currentIndex);
  }

  function playPreviousSong() {
    if (!playbackQueue.length) return;

    if (playerReady && ytPlayer.getCurrentTime() > 3) {
      ytPlayer.seekTo(0, true);
      return;
    }

    currentIndex--;

    if (currentIndex < 0) {
      currentIndex = playbackQueue.length - 1;
    }

    playSong(playbackQueue[currentIndex], playbackQueue, currentIndex);
  }

  function handleSongEnded() {
    if (repeatMode) {
      ytPlayer.seekTo(0, true);
      ytPlayer.playVideo();
    } else if (playbackQueue.length > 1 || radioMode) {
      playNextSong();
    } else {
      setStatus("Gaana khatam ho gaya.");
    }
  }

  // QUEUE

  function addToQueue(song) {
    if (!song?.videoId) return;

    if (playbackQueue.some(item => item.videoId === song.videoId)) {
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

    if (index < currentIndex) currentIndex--;

    renderQueue();
    updateNowPlaying();
  }

  function renderQueue() {
    const box = $("queueResults");
    if (!box) return;

    box.replaceChildren();

    if (!playbackQueue.length) {
      box.textContent = "♫ Queue khaali hai.";
      return;
    }

    playbackQueue.forEach((song, index) => {
      const row = document.createElement("div");
      row.className = "queue-item";

      const image = document.createElement("img");
      image.src = getThumbnail(song);
      image.alt = song.title;
      image.loading = "lazy";

      const title = document.createElement("span");
      title.textContent =
        (index === currentIndex ? "▶ " : "") + song.title;

      row.append(
        image,
        title,
        makeButton("▶", "Play", () =>
          playSong(song, playbackQueue, index)
        ),
        makeButton("✕", "Remove", () =>
          removeFromQueue(index)
        )
      );

      box.appendChild(row);
    });
  }

  // SEARCH

  async function fetchSongs(query, maxResults = 25) {
    if (!API_KEY) {
      throw new Error("config.js mein PRAFUL_CONFIG.YOUTUBE_API_KEY nahi mili.");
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
      throw new Error(data.error?.message || "YouTube search failed.");
    }

    const ids = (data.items || [])
      .map(item => item.id?.videoId)
      .filter(Boolean);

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
      throw new Error(details.error?.message || "Video details failed.");
    }

    const durations = new Map(
      (details.items || []).map(video => [
        video.id,
        durationSeconds(video.contentDetails?.duration)
      ])
    );

    return (data.items || [])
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
          item.snippet?.thumbnails?.default?.url || ""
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
      renderResults(songs);

      setStatus(
        songs.length
          ? "✅ " + songs.length + " gaane mile."
          : "Koi gaana nahi mila."
      );
    } catch (error) {
      if (requestNumber !== searchRequestNumber) return;

      console.error(error);
      setStatus("❌ " + error.message);
    }
  }

  function renderResults(songs) {
    results.replaceChildren();

    if (!songs.length) {
      results.textContent = "Koi result nahi mila.";
      return;
    }

    songs.forEach((song, index) => {
      const card = document.createElement("article");
      card.className = "video-card";

      const image = document.createElement("img");
      image.src = getThumbnail(song);
      image.alt = song.title;
      image.loading = "lazy";

      const info = document.createElement("div");
      info.className = "info";

      const heading = document.createElement("h3");
      heading.textContent = song.title;

      const channel = document.createElement("p");
      channel.textContent = song.channel;

      const buttons = document.createElement("div");
      buttons.className = "card-buttons";

      buttons.append(
        makeButton("▶", "Play", () =>
          playSong(song, songs, index)
        ),
        makeButton("➕", "Add to Queue", () =>
          addToQueue(song)
        )
      );

      info.append(heading, channel, buttons);
      card.append(image, info);
      results.appendChild(card);
    });
  }

  // RADIO

  async function loadRadioSongs() {
    if (radioLoading) return;

    radioLoading = true;
    setStatus("📻 Radio naye gaane search kar raha hai...");

    try {
      const query = input.value.trim() || "Hindi hit songs";
      const songs = await fetchSongs(query + " songs");

      const currentId = getCurrentSong()?.videoId;
      const newSongs = songs.filter(song => song.videoId !== currentId);

      if (!newSongs.length) {
        radioMode = false;
        updateMusicButtons();
        setStatus("Radio ke liye naye gaane nahi mile.");
        return;
      }

      playbackQueue = newSongs;
      currentIndex = 0;
      playSong(newSongs[0], newSongs, 0);
    } catch (error) {
      radioMode = false;
      updateMusicButtons();
      setStatus("Radio error: " + error.message);
    } finally {
      radioLoading = false;
    }
  }

  // MUSIC CONTROLS

  function addControls() {
    const panel = document.createElement("section");
    panel.id = "extraMusicControls";
    panel.className = "library-section";

    panel.innerHTML = `
      <h2>🎛 MUSIC CONTROL</h2>
      <p id="nowPlayingTitle">♫ Nothing playing</p>
      <div class="feature-buttons">
        <button id="radioBtn">📻 OFF</button>
        <button id="previousBtn">⏮</button>
        <button id="nextBtn">⏭</button>
        <button id="shuffleBtn">🔀 OFF</button>
        <button id="repeatBtn">🔁 OFF</button>
        <button id="lyricsBtn">🎤</button>
        <button id="trendingBtn">🔥</button>
      </div>
    `;

    document.querySelector(".player-section")
      ?.insertAdjacentElement("afterend", panel);

    const queue = document.createElement("section");
    queue.id = "queueSection";
    queue.className = "library-section";
    queue.innerHTML = `
      <h2>📂 QUEUE</h2>
      <div id="queueResults"></div>
    `;

    panel.insertAdjacentElement("afterend", queue);

    const voice = document.createElement("section");
    voice.id = "voiceInstallSection";
    voice.className = "library-section";
    voice.innerHTML = `
      <h2>🎙 VOICE / APP</h2>
      <div class="feature-buttons">
        <button id="voiceSearchBtn">🎙</button>
        <button id="installAppBtn" hidden>📱</button>
      </div>
    `;

    document.querySelector("footer")
      ?.insertAdjacentElement("beforebegin", voice);

    $("nextBtn").addEventListener("click", playNextSong);
    $("previousBtn").addEventListener("click", playPreviousSong);

    $("shuffleBtn").addEventListener("click", () => {
      shuffleMode = !shuffleMode;
      updateMusicButtons();
      setStatus(shuffleMode ? "Shuffle ON." : "Shuffle OFF.");
    });

    $("repeatBtn").addEventListener("click", () => {
      repeatMode = !repeatMode;
      updateMusicButtons();
      setStatus(repeatMode ? "Repeat ON." : "Repeat OFF.");
    });

    $("radioBtn").addEventListener("click", () => {
      radioMode = !radioMode;
      updateMusicButtons();

      if (radioMode) loadRadioSongs();
      else setStatus("Radio OFF.");
    });

    $("lyricsBtn").addEventListener("click", () => {
      const song = getCurrentSong() || currentResults[0];

      if (!song) {
        setStatus("Pehle gaana search karein.");
        return;
      }

      window.open(
        "https://www.google.com/search?q=" +
        encodeURIComponent(song.title + " lyrics"),
        "_blank",
        "noopener"
      );
    });

    $("trendingBtn").addEventListener("click", () => {
      input.value = "trending Hindi songs";
      searchSongs(input.value);
    });

    $("voiceSearchBtn").addEventListener("click", startVoiceSearch);
    $("installAppBtn").addEventListener("click", installApp);
  }

  function updateMusicButtons() {
    [
      ["shuffleBtn", shuffleMode, "🔀"],
      ["repeatBtn", repeatMode, "🔁"],
      ["radioBtn", radioMode, "📻"]
    ].forEach(([id, active, symbol]) => {
      const button = $(id);
      if (!button) return;

      button.textContent = active ? symbol + " ON" : symbol + " OFF";
      button.classList.toggle("active", active);
    });
  }

  // VOICE SEARCH

  function startVoiceSearch() {
    const Recognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!Recognition) {
      setStatus("Voice Search supported nahi hai.");
      return;
    }

    voiceRecognition = new Recognition();
    voiceRecognition.lang = "hi-IN";
    voiceRecognition.interimResults = false;

    voiceRecognition.onstart = () => setStatus("🎙 Bolna shuru karein.");

    voiceRecognition.onresult = event => {
      input.value = event.results[0][0].transcript;
      searchSongs(input.value);
    };

    voiceRecognition.onerror = () => {
      setStatus("Microphone permission check karein.");
    };

    voiceRecognition.onend = () => {
      voiceRecognition = null;
    };

    try {
      voiceRecognition.start();
    } catch (error) {
      setStatus("Voice Search start nahi hua.");
    }
  }

  // PWA INSTALL

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    deferredInstallPrompt = event;

    const button = $("installAppBtn");
    if (button) button.hidden = false;
  });

  async function installApp() {
    if (!deferredInstallPrompt) {
      setStatus("Chrome menu se Install app try karein.");
      return;
    }

    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
  }

  // EVENTS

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

  // INIT

  function initialize() {
    playerElement.hidden = false;
    playerElement.style.display = "block";
    playerElement.style.width = "100%";
    playerElement.style.aspectRatio = "16 / 9";

    if (placeholder) {
      placeholder.hidden = false;
    }

    addControls();
    renderQueue();
    updateMusicButtons();
    updateNowPlaying();

    // Player API loads when the user selects a song.
    setStatus("🔍 Gaana search karne ke liye upar likhein.");
  }

  initialize();

})();
