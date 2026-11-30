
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

  function loadData(storageKey) {
    try {
      return JSON.parse(localStorage.getItem(storageKey)) || [];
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
    history = history.filter(item => item.videoId !== song.videoId);
    history.unshift(song);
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
      playlistButton.addEventListener("click", () => addToPlaylist(song));

      const favoriteButton = document.createElement("button");
      favoriteButton.type = "button";

      function updateFavoriteText() {
        const saved = loadData(STORAGE.favorites).some(
          item => item.videoId === song.videoId
        );
        favoriteButton.textContent = saved ? "♥ Saved" : "♡ Favorite";
      }

      updateFavoriteText();
      favoriteButton.addEventListener("click", () => toggleFavorite(song));

      buttons.append(playlistButton, favoriteButton);
    } else if (type === "playlist" || type === "favorites") {
      const removeButton = document.createElement("button");
      removeButton.type = "button";
      removeButton.textContent = "हटाएँ";

      const storageKey =
        type === "playlist" ? STORAGE.playlist : STORAGE.favorites;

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
      results.textContent = "Koi result nahi mila. Dusra naam search karein.";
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
      const url = new URL("https://www.googleapis.com/youtube/v3/search");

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
        throw new Error(data.error?.message || "Search failed");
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
  throw new Error(detailsData.error?.message || "Duration check failed");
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

  player.hidden = true;
  renderLibraries();

  setStatus("Gaana search karne ke liye upar likhein.");
})();
