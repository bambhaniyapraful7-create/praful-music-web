
/* PRAFUL BAMBHANIYA KI MUSIC WEB */
(() => {
  "use strict";

  const form = document.getElementById("searchForm");
  const input = document.getElementById("searchInput");
  const results = document.getElementById("results");
  const statusBox = document.getElementById("status");
  const player = document.getElementById("player");
  const placeholder = document.getElementById("playerPlaceholder");

  const playlistResults = document.getElementById("playlistResults");
  const favoriteResults = document.getElementById("favoriteResults");
  const historyResults = document.getElementById("historyResults");

  const key = window.PRAFUL_CONFIG?.YOUTUBE_API_KEY;

  if (!form || !input || !results || !statusBox || !player) {
    console.error("HTML elements missing. Check index.html.");
    return;
  }

  const STORAGE = {
    playlist: "praful_music_playlist",
    favorites: "praful_music_favorites",
    history: "praful_music_history"
  };

  let currentResults = [];
  let sleepTimerId = null;

  // RECENTLY PLAYED: 24 GHANTE BAAD AUTO DELETE
  function loadData(storageKey) {
    try {
      const data = JSON.parse(localStorage.getItem(storageKey)) || [];

      if (storageKey === STORAGE.history) {
        const now = Date.now();

        const recentSongs = data.filter(song =>
          song.playedAt &&
          now - song.playedAt < 24 * 60 * 60 * 1000
        );

        localStorage.setItem(
          storageKey,
          JSON.stringify(recentSongs)
        );

        return recentSongs;
      }

      return data;
    } catch {
      return [];
    }
  }

  function saveData(storageKey, data) {
    localStorage.setItem(storageKey, JSON.stringify(data));
  }

  function setStatus(message) {
    statusBox.textContent = message;
  }

  function playSong(song) {
    if (!song || !song.videoId) return;

    player.src =
      "https://www.youtube-nocookie.com/embed/" +
      encodeURIComponent(song.videoId) +
      "?autoplay=1&playsinline=1";

    player.style.display = "block";
    player.hidden = false;

    if (placeholder) {
      placeholder.style.display = "none";
      placeholder.hidden = true;
    }

    player.scrollIntoView({
      behavior: "smooth",
      block: "center"
    });

    let history = loadData(STORAGE.history);

    history = history.filter(
      item => item.videoId !== song.videoId
    );

    history.unshift({
      ...song,
      playedAt: Date.now()
    });

    saveData(STORAGE.history, history.slice(0, 30));

    renderLibraries();
  }

  function addToPlaylist(song) {
    const playlist = loadData(STORAGE.playlist);

    if (playlist.some(item => item.videoId === song.videoId)) {
      setStatus("Yeh gaana pehle se Playlist mein hai.");
      return;
    }

    playlist.unshift(song);
    saveData(STORAGE.playlist, playlist);

    setStatus("Gaana Playlist mein add ho gaya!");
    renderLibraries();
  }

  function toggleFavorite(song) {
    let favorites = loadData(STORAGE.favorites);

    const exists = favorites.some(
      item => item.videoId === song.videoId
    );

    if (exists) {
      favorites = favorites.filter(
        item => item.videoId !== song.videoId
      );

      setStatus("Favorite se gaana hata diya.");
    } else {
      favorites.unshift(song);
      setStatus("Favorite mein gaana save ho gaya!");
    }

    saveData(STORAGE.favorites, favorites);

    renderLibraries();
    renderSearchResults(currentResults);
  }

  function removeSong(storageKey, videoId) {
    const updated = loadData(storageKey).filter(
      item => item.videoId !== videoId
    );

    saveData(storageKey, updated);

    renderLibraries();
    renderSearchResults(currentResults);
  }

  function createCard(song, type = "search") {
    const card = document.createElement("article");
    card.className = "video-card";

    const image = document.createElement("img");
    image.src = song.thumbnail || "";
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

    const play = document.createElement("button");
    play.type = "button";
    play.textContent = "▶ PLAY";
    play.addEventListener("click", () => playSong(song));

    buttons.appendChild(play);

    if (type === "search") {
      const playlistButton = document.createElement("button");
      playlistButton.type = "button";
      playlistButton.textContent = "+ Playlist";

      playlistButton.addEventListener(
        "click",
        () => addToPlaylist(song)
      );

      const favoriteButton = document.createElement("button");
      favoriteButton.type = "button";

      function updateFavoriteText() {
        const saved = loadData(STORAGE.favorites).some(
          item => item.videoId === song.videoId
        );

        favoriteButton.textContent = saved
          ? "♥ Saved"
          : "♡ Favorite";
      }

      updateFavoriteText();

      favoriteButton.addEventListener(
        "click",
        () => toggleFavorite(song)
      );

      buttons.append(playlistButton, favoriteButton);

    } else if (type === "playlist" || type === "favorites") {
      const removeButton = document.createElement("button");
      removeButton.type = "button";
      removeButton.textContent = "हटाएँ";

      const storageKey =
        type === "playlist"
          ? STORAGE.playlist
          : STORAGE.favorites;

      removeButton.addEventListener("click", () =>
        removeSong(storageKey, song.videoId)
      );

      buttons.appendChild(removeButton);
    }

    info.append(heading, channel, buttons);
    card.append(image, info);

    return card;
  }

  function renderSearchResults(songs) {
    results.replaceChildren();

    if (!songs.length) {
      results.textContent =
        "Koi result nahi mila. Dusra naam search karein.";
      return;
    }

    songs.forEach(song => {
      results.appendChild(createCard(song, "search"));
    });
  }

  function renderLibrary(container, songs, type, message) {
    if (!container) return;

    container.replaceChildren();

    if (!songs.length) {
      const empty = document.createElement("p");
      empty.className = "empty-library";
      empty.textContent = message;

      container.appendChild(empty);
      return;
    }

    songs.forEach(song => {
      container.appendChild(createCard(song, type));
    });
  }

  function renderLibraries() {
    renderLibrary(
      playlistResults,
      loadData(STORAGE.playlist),
      "playlist",
      "Aapki Playlist abhi khaali hai."
    );

    renderLibrary(
      favoriteResults,
      loadData(STORAGE.favorites),
      "favorites",
      "Abhi koi Favorite gaana nahi hai."
    );

    renderLibrary(
      historyResults,
      loadData(STORAGE.history),
      "history",
      "Abhi koi gaana Play nahi kiya gaya."
    );
  }

  function getDurationSeconds(duration) {
    const match = duration.match(
      /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/
    );

    if (!match) return 0;

    return (
      Number(match[1] || 0) * 3600 +
      Number(match[2] || 0) * 60 +
      Number(match[3] || 0)
    );
  }

  async function searchSongs(query) {
    query = String(query || "").trim();

    if (!query) {
      setStatus("Pehle gaane ka naam likhein.");
      return;
    }

    if (!key || key === "PASTE_YOUR_NEW_API_KEY_HERE") {
      setStatus("config.js mein YouTube API key check karein.");
      return;
    }

    setStatus("YouTube par gaane search ho rahe hain...");
    results.replaceChildren();

    try {
      const url = new URL(
        "https://www.googleapis.com/youtube/v3/search"
      );

      url.search = new URLSearchParams({
        part: "snippet",
        type: "video",
        videoCategoryId: "10",
        maxResults: "24",
        safeSearch: "strict",
        q: query,
        key: key
      });

      const response = await fetch(url);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error?.message || "Search failed"
        );
      }

      const videoIds = (data.items || [])
        .map(item => item.id?.videoId)
        .filter(Boolean);

      if (!videoIds.length) {
        currentResults = [];
        renderSearchResults(currentResults);
        setStatus("Koi result nahi mila.");
        return;
      }

      const detailsUrl = new URL(
        "https://www.googleapis.com/youtube/v3/videos"
      );

      detailsUrl.search = new URLSearchParams({
        part: "contentDetails",
        id: videoIds.join(","),
        key: key
      });

      const detailsResponse = await fetch(detailsUrl);
      const detailsData = await detailsResponse.json();

      if (!detailsResponse.ok) {
        throw new Error(
          detailsData.error?.message || "Duration check failed"
        );
      }

      const durationMap = new Map(
        (detailsData.items || []).map(item => [
          item.id,
          getDurationSeconds(item.contentDetails.duration)
        ])
      );

      currentResults = (data.items || [])
        .filter(item =>
          item.id?.videoId &&
          (durationMap.get(item.id.videoId) || 0) >= 120
        )
        .map(item => ({
          videoId: item.id.videoId,
          title: item.snippet.title,
          channel: item.snippet.channelTitle,
          thumbnail:
            item.snippet.thumbnails.medium?.url ||
            item.snippet.thumbnails.default?.url ||
            ""
        }));

      renderSearchResults(currentResults);

      setStatus(
        currentResults.length
          ? `${currentResults.length} results mile. PLAY dabakar gaana sunein.`
          : "Koi result nahi mila. Dusra naam search karein."
      );

    } catch (error) {
      console.error("YouTube API error:", error);

      setStatus(
        "Error: " + error.message +
        ". API key, YouTube Data API v3 aur quota check karein."
      );
    }
  }

  // EXTRA MUSIC FEATURES
  function addFeatureControls() {
    const playerSection = document.querySelector(".player-section");

    if (
      !playerSection ||
      document.getElementById("extraMusicFeatures")
    ) return;

    const panel = document.createElement("div");
    panel.id = "extraMusicFeatures";
    panel.className = "library-section";

    panel.innerHTML = `
      <div class="section-heading">
        <div>
          <p class="eyebrow">MORE MUSIC TOOLS</p>
          <h2>MUSIC FEATURES</h2>
        </div>
      </div>

      <div class="card-buttons feature-buttons">
        <button type="button" id="trendingBtn">
          🔥 TRENDING SONGS
        </button>

        <button type="button" id="smartPlaylistBtn">
          ✨ SMART PLAYLIST
        </button>

        <button type="button" id="lyricsBtn">
          🎤 FIND LYRICS
        </button>
      </div>

      <div id="smartPlaylistResults" class="results empty-library">
        Smart Playlist yahan dikhegi.
      </div>

      <div class="sleep-tools">
        <label for="sleepTimerSelect">⏱ Sleep Timer:</label>

        <select id="sleepTimerSelect">
          <option value="0">Off</option>
          <option value="5">5 minutes</option>
          <option value="10">10 minutes</option>
          <option value="15">15 minutes</option>
          <option value="30">30 minutes</option>
          <option value="60">60 minutes</option>
        </select>

        <button type="button" id="setSleepTimerBtn">
          SET TIMER
        </button>

        <p id="sleepTimerStatus" role="status">
          Timer off.
        </p>
      </div>

      <p class="feature-note">
        Live synced lyrics aur audio equalizer YouTube embedded player mein supported nahi hain.
      </p>
    `;

    playerSection.insertAdjacentElement("afterend", panel);

    // TRENDING SONGS
    document.getElementById("trendingBtn")
      .addEventListener("click", () => {
        input.value = "trending Hindi songs 2026";
        searchSongs(input.value);
      });

    // SMART PLAYLIST
    document.getElementById("smartPlaylistBtn")
      .addEventListener("click", () => {
        const combined = [
          ...loadData(STORAGE.history),
          ...loadData(STORAGE.favorites),
          ...loadData(STORAGE.playlist)
        ];

        const unique = [];
        const seen = new Set();

        for (const song of combined) {
          if (
            song &&
            song.videoId &&
            !seen.has(song.videoId)
          ) {
            seen.add(song.videoId);
            unique.push(song);
          }
        }

        renderLibrary(
          document.getElementById("smartPlaylistResults"),
          unique,
          "history",
          "Smart Playlist banane ke liye pehle kuch gaane play ya favorite karein."
        );

        setStatus(
          unique.length
            ? `Smart Playlist ready: ${unique.length} gaane. Yeh aapki history aur favourites se bani hai.`
            : "Smart Playlist ke liye pehle gaane play ya favourite karein."
        );

        document.getElementById("smartPlaylistResults")
          ?.scrollIntoView({
            behavior: "smooth",
            block: "center"
          });
      });

    // LYRICS SEARCH
    document.getElementById("lyricsBtn")
      .addEventListener("click", () => {
        const current =
          loadData(STORAGE.history)[0] || currentResults[0];

        if (!current) {
          setStatus(
            "Pehle koi gaana play ya search karein, phir lyrics dhoondhein."
          );
          return;
        }

        const query = encodeURIComponent(
          `${current.title} ${current.channel} lyrics`
        );

        window.open(
          `https://www.youtube.com/results?search_query=${query}`,
          "_blank",
          "noopener"
        );

        setStatus(
          "Lyrics ke liye YouTube search khol diya. Live synchronized lyrics available nahi hain."
        );
      });

    // SLEEP TIMER
    document.getElementById("setSleepTimerBtn")
      .addEventListener("click", () => {
        if (sleepTimerId) {
          clearTimeout(sleepTimerId);
          sleepTimerId = null;
        }

        const minutes = Number(
          document.getElementById("sleepTimerSelect").value
        );

        const timerStatus =
          document.getElementById("sleepTimerStatus");

        if (!minutes) {
          timerStatus.textContent = "Timer off.";
          return;
        }

        timerStatus.textContent =
          `Music ${minutes} minute baad band ho jayega.`;

        sleepTimerId = setTimeout(() => {
          player.src = "";
          player.hidden = true;
          player.style.display = "none";

          if (placeholder) {
            placeholder.hidden = false;
            placeholder.style.display = "";
          }

          timerStatus.textContent =
            "Sleep Timer: music stopped.";

          setStatus("Sleep Timer ne music band kar diya.");
          sleepTimerId = null;

        }, minutes * 60 * 1000);
      });
  }

  // SEARCH FORM
  form.addEventListener("submit", event => {
    event.preventDefault();
    searchSongs(input.value);
  });

  // SEARCH CHIPS
  document.querySelectorAll("[data-query]").forEach(button => {
    button.addEventListener("click", () => {
      input.value = button.dataset.query || "";
      searchSongs(input.value);
    });
  });

  player.hidden = true;

  addFeatureControls();
  renderLibraries();

  // HAR 1 MINUTE MEIN EXPIRED HISTORY CHECK
  setInterval(() => {
    loadData(STORAGE.history);
    renderLibraries();
  }, 60 * 1000);

  setStatus("Gaana search karne ke liye upar likhein.");

})();
