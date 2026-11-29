
/* PRAFUL BAMBHANIYA KI MUSIC WEB */
(() => {
  "use strict";

  const form = document.getElementById("searchForm");
  const input = document.getElementById("searchInput");
  const results = document.getElementById("results");
  const statusBox = document.getElementById("status");
  const player = document.getElementById("player");
  const placeholder = document.getElementById("playerPlaceholder");

  const key = window.PRAFUL_CONFIG?.YOUTUBE_API_KEY;

  if (!form || !input || !results || !statusBox || !player) {
    console.error("HTML elements missing. Check index.html.");
    return;
  }

  async function searchSongs(query) {
    query = String(query || "").trim();

    if (!query) {
      statusBox.textContent = "Pehle gaane ka naam likhein.";
      return;
    }

    if (!key || key === "PASTE_YOUR_NEW_API_KEY_HERE") {
      statusBox.textContent = "config.js mein YouTube API key check karein.";
      return;
    }

    statusBox.textContent = "YouTube par gaane search ho rahe hain...";
    results.innerHTML = "";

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

      if (!data.items || data.items.length === 0) {
        statusBox.textContent =
          "Koi result nahi mila. Dusra naam search karein.";
        return;
      }

      data.items.forEach(item => {
        const id = item.id?.videoId;
        if (!id) return;

        const title = item.snippet.title;
        const channel = item.snippet.channelTitle;
        const thumb =
          item.snippet.thumbnails.medium?.url ||
          item.snippet.thumbnails.default?.url;

        const card = document.createElement("article");
        card.className = "video-card";

        const image = document.createElement("img");
        image.src = thumb || "";
        image.alt = title;
        image.loading = "lazy";

        const info = document.createElement("div");
        info.className = "info";

        const heading = document.createElement("h3");
        heading.textContent = title;

        const channelText = document.createElement("p");
        channelText.textContent = channel;

        const play = document.createElement("button");
        play.textContent = "▶ PLAY";
        play.type = "button";

        play.addEventListener("click", () => {
          player.src =
            "https://www.youtube-nocookie.com/embed/" +
            encodeURIComponent(id) +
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
        });

        info.append(heading, channelText, play);
        card.append(image, info);
        results.append(card);
      });

      statusBox.textContent =
        `${data.items.length} results mile. PLAY dabakar gaana sunein.`;

    } catch (error) {
      console.error("YouTube API error:", error);
      statusBox.textContent =
        "Error: " + error.message +
        ". API key, YouTube Data API v3 aur quota check karein.";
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
  statusBox.textContent =
    "Gaana search karne ke liye upar likhein.";

})();
