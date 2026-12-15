import { projects } from "./data/projects.js";

const root = document.documentElement;
const detailNav = document.querySelector(".detail-gnb");
const detailShell = document.querySelector(".detail-shell");
const currentProject = projects.find((project) => project.slug === document.body.dataset.projectSlug);
const contributionList = document.querySelector("[data-contribution-list]");
const tocLinks = [...document.querySelectorAll(".detail-toc a[href^='#']")];
let themeLineTimer;
let overviewSnapTriggered = false;
let overviewSnapAnimating = false;
let touchStartY = 0;
let previousNavScrollY = window.scrollY;
let navScrollDirection = 0;
let navScrollTravel = 0;
const lastProjectStorageKey = "portfolio-last-project-slug";
const canUseOverviewSnap = window.matchMedia("(hover: hover) and (pointer: fine)");
const reducedMotionMedia = window.matchMedia("(prefers-reduced-motion: reduce)");
const usesReactDetailRuntime = Boolean(
  document.querySelector("[data-react-detail-runtime]"),
);

const setSessionItem = (key, value) => {
  try {
    window.sessionStorage?.setItem(key, value);
  } catch {
    // Storage can be unavailable in some privacy or embedded browser contexts.
  }
};

const trackComingSoonCta = (ctaName) => {
  window.gtag?.("event", "coming_soon_cta_click", {
    project_name: currentProject?.analyticsId,
    cta_name: ctaName,
  });
};

root.classList.add("detail-root");

const renderDetailNav = () => {
  if (!detailNav || !currentProject) return;

  detailNav.innerHTML = `
    <a class="site-mark" href="../../" aria-label="Back to Suji Kweon's portfolio">
      <span class="site-mark-back" aria-hidden="true"></span>
      SUJI KWEON
    </a>
    <button class="theme-toggle" type="button" aria-label="Toggle dark and light mode" aria-pressed="false">
      <span class="theme-icon theme-icon-sun" aria-hidden="true">
        <img class="theme-icon-image theme-icon-image-dark" src="../../assets/common/theme-toggle-sun-dark.svg" alt="" />
        <img class="theme-icon-image theme-icon-image-light" src="../../assets/common/theme-toggle-sun-light.svg" alt="" />
      </span>
      <span class="theme-icon theme-icon-moon" aria-hidden="true">
        <img class="theme-icon-image theme-icon-image-dark" src="../../assets/common/theme-toggle-moon-dark.svg" alt="" />
        <img class="theme-icon-image theme-icon-image-light" src="../../assets/common/theme-toggle-moon-light.svg" alt="" />
      </span>
    </button>
  `;
};

if (!usesReactDetailRuntime) renderDetailNav();

detailNav?.addEventListener("click", (event) => {
  const link = event.target.closest(".site-mark");
  if (
    !link || event.defaultPrevented || event.button !== 0 ||
    event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
    window.history.length <= 1
  ) return;

  event.preventDefault();
  window.history.back();
});

const renderDetailHeader = () => {
  if (!detailShell || !currentProject || detailShell.querySelector(".detail-title-section")) return;

  const titleSection = document.createElement("section");
  titleSection.className = "detail-title-section";

  const titleInner = document.createElement("div");
  titleInner.className = "detail-title-inner";

  const header = document.createElement("header");
  header.className = "detail-header";

  const number = document.createElement("p");
  number.textContent = currentProject.number;

  const title = document.createElement("h1");
  title.className = "display-title";
  currentProject.title.split("|").forEach((line, index) => {
    if (index > 0) title.append(document.createElement("br"));
    title.append(document.createTextNode(line));
  });

  const keywords = document.createElement("div");
  keywords.className = "detail-keywords";
  keywords.setAttribute("aria-label", "Keywords");
  keywords.replaceChildren(
    ...currentProject.keywords.map((keyword) => {
      const keywordBadge = document.createElement("span");
      keywordBadge.textContent = keyword;

      return keywordBadge;
    }),
  );

  header.append(number, title, keywords);

  if (currentProject.brief?.length) {
    const brief = document.createElement("div");
    brief.className = "detail-header-brief";
    brief.replaceChildren(
      ...currentProject.brief.map((briefItem) => {
        const paragraph = document.createElement("p");
        paragraph.textContent = briefItem;

        return paragraph;
      }),
    );

    header.append(brief);
  }

  titleInner.append(header);
  titleSection.append(titleInner);
  detailShell.prepend(titleSection);
};

if (!usesReactDetailRuntime) renderDetailHeader();

const renderContributions = () => {
  if (!contributionList || !currentProject?.contribution?.length) return;

  contributionList.replaceChildren(
    ...currentProject.contribution.map((item) => {
      const listItem = document.createElement("li");
      listItem.textContent = item;

      return listItem;
    }),
  );
};

if (!usesReactDetailRuntime) renderContributions();

const setupComingSoonTape = () => {
  if (!document.body.classList.contains("detail-coming-soon-page")) return;

  const desktopPointer = window.matchMedia("(hover: hover) and (pointer: fine) and (min-width: 360px)");
  const isIpadLike = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  const isMobileDevice = /Android|iPad|iPhone|iPod/i.test(navigator.userAgent) || isIpadLike;
  const maxSegments = 40;
  const minGestureDistance = 120;
  const minAngleDelta = 0.22;
  const tapeCooldown = 320;
  const tapeDrawDuration = 600;
  const edgeBleed = 240;
  let canvas;
  let context;
  let deviceScale = 1;
  let lastPoint;
  let lastTapeAngle;
  let lastTapeTime = 0;
  let animationFrame;
  let segments = [];
  let tapePatternImage;
  let tapePatternSource = "";

  const canUseTape = () => desktopPointer.matches && !isMobileDevice;

  const removeTape = () => {
    lastPoint = null;
    lastTapeAngle = undefined;
    lastTapeTime = 0;
    segments = [];
    window.cancelAnimationFrame(animationFrame);
    canvas?.remove();
    canvas = null;
    context = null;
  };

  const getImageSource = (value) => {
    const trimmedValue = value?.trim();

    if (!trimmedValue || trimmedValue === "none") return "";

    const urlMatch = trimmedValue.match(/^url\((['"]?)(.*?)\1\)$/);

    return urlMatch ? urlMatch[2] : "";
  };

  const syncTapePatternImage = (source) => {
    if (!source) {
      tapePatternSource = "";
      tapePatternImage = undefined;
      return;
    }

    if (!source || source === tapePatternSource) return;

    tapePatternSource = source;
    tapePatternImage = new Image();
    tapePatternImage.decoding = "async";
    tapePatternImage.onload = () => redrawTape();
    tapePatternImage.src = new URL(source, import.meta.url).href;
  };

  const getTapeSettings = () => {
    const style = canvas ? window.getComputedStyle(canvas) : null;
    const thickness = Number.parseFloat(style?.getPropertyValue("--tape-thickness")) || 64;
    const patternSource = getImageSource(style?.getPropertyValue("--tape-pattern-image"));

    syncTapePatternImage(patternSource);

    return {
      thickness,
      color: style?.getPropertyValue("--tape-color").trim() || "rgb(60, 60, 60)",
      patternOpacity: Number.parseFloat(style?.getPropertyValue("--tape-pattern-opacity")) || 1,
      patternScale: Number.parseFloat(style?.getPropertyValue("--tape-pattern-scale")) || 1,
    };
  };

  const getAngleDelta = (fromAngle, toAngle) => Math.abs(Math.atan2(
    Math.sin(toAngle - fromAngle),
    Math.cos(toAngle - fromAngle),
  ));

  const easeOutCubic = (value) => 1 - ((1 - value) ** 3);

  const drawTapeSegment = (segment, now = performance.now()) => {
    if (!context) return;

    const settings = getTapeSettings();
    const halfThickness = settings.thickness / 2;
    const tornInset = Math.min(settings.thickness * 0.18, 28);
    const endNoise = segment.noise;
    const progress = Math.min((now - segment.createdAt) / tapeDrawDuration, 1);
    const visibleLength = Math.max(segment.length * easeOutCubic(progress), settings.thickness * 0.32);

    context.save();
    context.translate(segment.x, segment.y);
    context.rotate(segment.angle);

    context.beginPath();
    context.moveTo(endNoise.startTop, -halfThickness);
    context.lineTo(visibleLength - tornInset + endNoise.endTop, -halfThickness);
    context.lineTo(visibleLength + endNoise.endMid, -halfThickness * 0.18);
    context.lineTo(visibleLength - tornInset + endNoise.endBottom, halfThickness);
    context.lineTo(endNoise.startBottom, halfThickness);
    context.lineTo(endNoise.startMid, halfThickness * 0.12);
    context.closePath();
    context.fillStyle = settings.color;
    context.fill();

    if (tapePatternImage?.complete && tapePatternImage.naturalWidth) {
      const patternWidth = tapePatternImage.naturalWidth * settings.patternScale;
      const patternHeight = tapePatternImage.naturalHeight * settings.patternScale;

      if (!patternWidth || !patternHeight) {
        context.restore();
        return;
      }

      context.save();
      context.clip();
      context.globalAlpha = settings.patternOpacity;

      for (let x = 0; x < visibleLength; x += patternWidth) {
        for (let y = -halfThickness; y < halfThickness; y += patternHeight) {
          context.drawImage(tapePatternImage, x, y, patternWidth, patternHeight);
        }
      }

      context.restore();
    }

    context.restore();
  };

  const redrawTape = (now = performance.now()) => {
    if (!context || !canvas) return;

    context.clearRect(0, 0, canvas.width / deviceScale, canvas.height / deviceScale);
    segments.forEach((segment) => drawTapeSegment(segment, now));
  };

  const queueRedraw = () => {
    window.cancelAnimationFrame(animationFrame);
    animationFrame = window.requestAnimationFrame((now) => {
      redrawTape(now);

      if (segments.some((segment) => now - segment.createdAt < tapeDrawDuration)) {
        queueRedraw();
      }
    });
  };

  const resizeCanvas = () => {
    if (!canvas) return;

    deviceScale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.ceil(window.innerWidth * deviceScale);
    canvas.height = Math.ceil(window.innerHeight * deviceScale);
    context = canvas.getContext("2d");
    context.setTransform(deviceScale, 0, 0, deviceScale, 0, 0);
    redrawTape();
  };

  const ensureCanvas = () => {
    if (canvas) return canvas;

    canvas = document.createElement("canvas");
    canvas.className = "detail-tape-canvas";
    canvas.setAttribute("aria-hidden", "true");
    document.body.append(canvas);
    resizeCanvas();

    return canvas;
  };

  const createNoise = () => ({
    startTop: Math.random() * 10 - 4,
    startMid: Math.random() * 12 - 6,
    startBottom: Math.random() * 10 - 4,
    endTop: Math.random() * 14 - 7,
    endMid: Math.random() * 18 - 9,
    endBottom: Math.random() * 14 - 7,
  });

  const getViewportTapeLine = (point, angle) => {
    const directionX = Math.cos(angle);
    const directionY = Math.sin(angle);
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const intersections = [];

    const addIntersection = (t) => {
      const x = point.x + directionX * t;
      const y = point.y + directionY * t;

      if (x >= -1 && x <= viewportWidth + 1 && y >= -1 && y <= viewportHeight + 1) {
        intersections.push(t);
      }
    };

    if (Math.abs(directionX) > 0.001) {
      addIntersection((0 - point.x) / directionX);
      addIntersection((viewportWidth - point.x) / directionX);
    }

    if (Math.abs(directionY) > 0.001) {
      addIntersection((0 - point.y) / directionY);
      addIntersection((viewportHeight - point.y) / directionY);
    }

    if (intersections.length < 2) {
      const fallbackLength = Math.hypot(viewportWidth, viewportHeight) + edgeBleed * 2;

      return {
        x: point.x - directionX * (fallbackLength / 2),
        y: point.y - directionY * (fallbackLength / 2),
        length: fallbackLength,
        angle,
      };
    }

    const startT = Math.min(...intersections) - edgeBleed;
    const endT = Math.max(...intersections) + edgeBleed;

    return {
      x: point.x + directionX * startT,
      y: point.y + directionY * startT,
      length: endT - startT,
      angle,
    };
  };

  const addTapeSegment = (from, to) => {
    const distanceX = to.x - from.x;
    const distanceY = to.y - from.y;
    const distance = Math.hypot(distanceX, distanceY);

    if (distance < minGestureDistance) return false;

    const angle = Math.atan2(distanceY, distanceX);
    const now = performance.now();

    if (now - lastTapeTime < tapeCooldown) return false;
    if (lastTapeAngle !== undefined && getAngleDelta(lastTapeAngle, angle) < minAngleDelta) return false;

    ensureCanvas();

    const tapeLine = getViewportTapeLine(to, angle);
    const segment = {
      x: tapeLine.x,
      y: tapeLine.y,
      length: tapeLine.length,
      angle: tapeLine.angle,
      noise: createNoise(),
      createdAt: now,
    };

    segments.push(segment);
    lastTapeAngle = angle;
    lastTapeTime = now;

    if (segments.length > maxSegments) {
      segments.shift();
    }

    queueRedraw();

    return true;
  };

  const handlePointerMove = (event) => {
    if (!canUseTape() || event.pointerType !== "mouse") return;

    const currentPoint = {
      x: event.clientX,
      y: event.clientY,
    };

    if (!lastPoint) {
      lastPoint = currentPoint;
      return;
    }

    if (addTapeSegment(lastPoint, currentPoint)) {
      lastPoint = currentPoint;
    }
  };

  const syncTapeAvailability = () => {
    if (!canUseTape()) removeTape();
  };

  window.addEventListener("pointermove", handlePointerMove, { passive: true });
  window.addEventListener("pointerleave", () => {
    lastPoint = null;
  });
  window.addEventListener("blur", () => {
    lastPoint = null;
  });
  window.addEventListener("resize", resizeCanvas);
  desktopPointer.addEventListener("change", syncTapeAvailability);
};

setupComingSoonTape();

const themeToggle = document.querySelector(".theme-toggle");

if (currentProject) {
  setSessionItem(lastProjectStorageKey, currentProject.slug);
}

const applyTheme = (theme) => {
  root.dataset.theme = theme;
  themeToggle?.setAttribute("aria-pressed", String(theme === "dark"));
  localStorage.setItem("portfolio-theme", theme);
};

const triggerThemeLineSwap = () => {
  window.clearTimeout(themeLineTimer);
  root.classList.remove("is-theme-switching-lines");
  void root.offsetWidth;
  root.classList.add("is-theme-switching-lines");
  themeLineTimer = window.setTimeout(() => {
    root.classList.remove("is-theme-switching-lines");
  }, 360);
};

const setDetailNavHidden = (isHidden) => {
  detailNav?.classList.toggle("is-scroll-hidden", isHidden);
  root.classList.toggle("is-detail-nav-hidden", isHidden);
};

const syncDetailNav = () => {
  if (!detailNav) return;

  const currentScrollY = Math.max(0, window.scrollY);
  const scrollDelta = currentScrollY - previousNavScrollY;
  const scrollDirection = Math.sign(scrollDelta);

  detailNav.classList.toggle("is-scrolled", currentScrollY > 50);

  if (currentScrollY <= 50) {
    setDetailNavHidden(false);
    navScrollDirection = 0;
    navScrollTravel = 0;
  } else if (scrollDirection !== 0) {
    if (scrollDirection !== navScrollDirection) {
      navScrollDirection = scrollDirection;
      navScrollTravel = 0;
    }

    navScrollTravel += Math.abs(scrollDelta);

    if (navScrollTravel >= 8) {
      setDetailNavHidden(scrollDirection > 0);
      navScrollTravel = 0;
    }
  }

  previousNavScrollY = currentScrollY;
};

const tocTargets = tocLinks
  .map((link) => {
    const id = link.getAttribute("href")?.slice(1);
    const target = id ? document.getElementById(id) : null;

    return target && !target.hidden ? { id, link, target } : null;
  })
  .filter(Boolean);

const setActiveToc = (activeId) => {
  tocLinks.forEach((link) => {
    const isActive = link.getAttribute("href") === `#${activeId}`;

    if (isActive) {
      link.setAttribute("aria-current", "true");
    } else {
      link.removeAttribute("aria-current");
    }
  });
};

const syncActiveToc = () => {
  if (!tocTargets.length) return;

  const readingLine = window.scrollY + window.innerHeight * 0.36;
  const getDocumentTop = (target) => target.getBoundingClientRect().top + window.scrollY;
  let activeTarget = tocTargets[0];

  tocTargets.forEach((tocTarget) => {
    if (getDocumentTop(tocTarget.target) <= readingLine) {
      activeTarget = tocTarget;
    }
  });

  setActiveToc(activeTarget.id);
};

const setupAffectedUserVideos = () => {
  const mobileVideoMedia = window.matchMedia("(max-width: 920px)");
  const videoCards = [];
  let activeScrollVideo;
  const mobileLoopDelay = 200;

  const isAffectedVideoActive = (card) =>
    card.classList.contains("is-video-hovering") || card.classList.contains("is-scroll-video-active");

  const clearVideoLoopTimer = (item) => {
    window.clearTimeout(item.loopTimer);
    item.loopTimer = undefined;
  };

  const configureVideoLoop = (item) => {
    const { card, video } = item;

    clearVideoLoopTimer(item);

    if (!mobileVideoMedia.matches) {
      video.loop = true;
      video.onended = null;
      return;
    }

    video.loop = false;
    video.onended = () => {
      clearVideoLoopTimer(item);
      item.loopTimer = window.setTimeout(() => {
        if (!mobileVideoMedia.matches || !isAffectedVideoActive(card)) return;

        video.currentTime = 0;
        video.play().catch(() => {});
      }, mobileLoopDelay);
    };
  };

  const playAffectedVideo = (item, className) => {
    const { card, video } = item;

    configureVideoLoop(item);
    card.classList.add(className);
    if (video.ended) video.currentTime = 0;
    video.play().catch(() => {});
  };

  const stopVideo = (item, className) => {
    const { card, video } = item;

    card.classList.remove(className);
    if (isAffectedVideoActive(card)) return;

    clearVideoLoopTimer(item);
    video.onended = null;
    video.loop = true;
    video.pause();
    video.currentTime = 0;
  };

  document.querySelectorAll(".affected-user-card-video").forEach((video) => {
    const card = video.closest(".affected-user-card");
    if (!card) return;

    video.loop = true;
    let videoLeaveTimer;
    const videoItem = { card, loopTimer: undefined, video };
    videoCards.push(videoItem);

    const markVideoReady = () => {
      card.classList.add("has-hover-video");
    };

    if (video.readyState >= 2) {
      markVideoReady();
    } else {
      video.addEventListener("loadeddata", markVideoReady, { once: true });
      video.addEventListener("canplay", markVideoReady, { once: true });
      window.setTimeout(() => {
        if (video.readyState >= 2) markVideoReady();
      }, 250);
    }

    card.addEventListener("pointerenter", () => {
      if (!card.classList.contains("has-hover-video")) return;

      window.clearTimeout(videoLeaveTimer);
      playAffectedVideo(videoItem, "is-video-hovering");
    });

    card.addEventListener("pointerleave", () => {
      window.clearTimeout(videoLeaveTimer);
      videoLeaveTimer = window.setTimeout(() => {
        stopVideo(videoItem, "is-video-hovering");
      }, 160);
    });
  });

  if (!videoCards.length) return;

  const syncScrollVideo = () => {
    if (!mobileVideoMedia.matches) {
      if (activeScrollVideo) {
        stopVideo(activeScrollVideo, "is-scroll-video-active");
        activeScrollVideo = undefined;
      }
      return;
    }

    const viewportCenter = window.innerHeight * 0.5;
    let nextScrollVideo;
    let closestDistance = Infinity;

    videoCards.forEach((item) => {
      const rect = item.card.getBoundingClientRect();
      const isVisible = rect.top < window.innerHeight * 0.76 && rect.bottom > window.innerHeight * 0.24;
      if (!isVisible) return;

      const cardCenter = rect.top + rect.height * 0.5;
      const distance = Math.abs(cardCenter - viewportCenter);
      if (distance < closestDistance) {
        closestDistance = distance;
        nextScrollVideo = item;
      }
    });

    if (nextScrollVideo === activeScrollVideo) return;

    if (activeScrollVideo) {
      stopVideo(activeScrollVideo, "is-scroll-video-active");
    }

    activeScrollVideo = nextScrollVideo;

    if (activeScrollVideo?.card.classList.contains("has-hover-video")) {
      activeScrollVideo.video.currentTime = 0;
      playAffectedVideo(activeScrollVideo, "is-scroll-video-active");
    }
  };

  videoCards.forEach(({ video }) => {
    video.addEventListener("loadeddata", syncScrollVideo);
    video.addEventListener("canplay", syncScrollVideo);
  });

  window.addEventListener("scroll", syncScrollVideo, { passive: true });
  window.addEventListener("resize", syncScrollVideo);
  mobileVideoMedia.addEventListener?.("change", syncScrollVideo);
  syncScrollVideo();
};

const setupProblemFindingVideos = () => {
  const videos = [...document.querySelectorAll("[data-problem-video]")];
  if (!videos.length) return;

  const getRange = (video) => {
    const startTime = Number.parseFloat(video.dataset.startTime) || 0;
    const requestedEndTime = Number.parseFloat(video.dataset.endTime);
    const endTime = Number.isFinite(requestedEndTime)
      ? Math.min(requestedEndTime, video.duration || requestedEndTime)
      : video.duration;

    return { startTime, endTime };
  };

  const seekToStart = (video) => {
    const { startTime } = getRange(video);
    const maxStartTime = Number.isFinite(video.duration) && video.duration > 0
      ? Math.max(0, video.duration - 0.05)
      : startTime;
    video.currentTime = Math.min(startTime, maxStartTime);
  };

  videos.forEach((video) => {
    const stack = video.closest(".solution-phone-screen-stack");
    const frame = video.closest(".problem-frame");
    const button = frame?.querySelector("[data-solution-video-toggle]");
    const replayButton = frame?.querySelector("[data-solution-video-replay]");

    video.muted = true;
    video.playsInline = true;
    video.playbackRate = 1;

    const syncVideoButton = () => {
      const isPlaying = !video.paused && !video.ended;
      const { startTime } = getRange(video);
      const hasStarted = isPlaying || video.currentTime > startTime + 0.01;

      stack?.classList.toggle("has-video-started", hasStarted);
      button?.classList.toggle("is-playing", isPlaying);
      button?.setAttribute("aria-label", isPlaying ? "Pause solution video" : "Play solution video");
      button?.setAttribute("aria-pressed", String(isPlaying));
    };

    button?.addEventListener("click", () => {
      if (!video.paused && !video.ended) {
        video.pause();
        return;
      }

      const { startTime, endTime } = getRange(video);
      if (video.currentTime < startTime || (Number.isFinite(endTime) && video.currentTime >= endTime)) {
        seekToStart(video);
      }
      video.play().catch(syncVideoButton);
      syncVideoButton();
    });

    replayButton?.addEventListener("click", () => {
      seekToStart(video);
      video.play().catch(syncVideoButton);
      syncVideoButton();
    });

    video.addEventListener("loadedmetadata", () => {
      seekToStart(video);
      syncVideoButton();
    });
    video.addEventListener("timeupdate", () => {
      const { endTime } = getRange(video);
      if (!Number.isFinite(endTime) || video.currentTime < endTime) return;

      seekToStart(video);
      video.play().catch(syncVideoButton);
    });
    video.addEventListener("play", syncVideoButton);
    video.addEventListener("pause", syncVideoButton);
    video.addEventListener("ended", syncVideoButton);

    if (video.readyState >= 1) seekToStart(video);
    syncVideoButton();
  });

  const setVideosPlaying = (shouldPlay) => {
    videos.forEach((video) => {
      if (!shouldPlay) {
        video.pause();
        return;
      }

      const { startTime, endTime } = getRange(video);
      if (
        video.readyState >= 1
        && (video.currentTime < startTime || (Number.isFinite(endTime) && video.currentTime >= endTime))
      ) {
        seekToStart(video);
      }
      video.play().catch(() => {});
    });
  };

  const section = videos[0].closest("#problem") || videos[0].parentElement;
  if (section && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      ([entry]) => setVideosPlaying(entry.isIntersecting),
      { threshold: 0.15 },
    );
    observer.observe(section);
    return;
  }

  setVideosPlaying(true);
};

const setupAffectedUserActiveState = () => {
  document.querySelectorAll(".affected-user-cards, .why-mattered-cards").forEach((container) => {
    const cards = [...container.querySelectorAll(".affected-user-card")];
    if (!cards.length) return;

    const keepsLastActive = container.classList.contains("why-mattered-cards");
    let leaveTimer;

    const setActiveCard = (card) => {
      window.clearTimeout(leaveTimer);

      const isStaffCard = card.classList.contains("affected-user-card--staff") || cards.indexOf(card) === 1;
      container.classList.toggle("is-customer-active", !isStaffCard);
      container.classList.toggle("is-staff-active", isStaffCard);
    };

    cards.forEach((card) => {
      card.addEventListener("pointerenter", () => {
        setActiveCard(card);
      });
    });

    container.addEventListener("pointerenter", () => {
      window.clearTimeout(leaveTimer);
    });

    container.addEventListener("pointerleave", () => {
      window.clearTimeout(leaveTimer);
      if (keepsLastActive) return;

      leaveTimer = window.setTimeout(() => {
        container.classList.remove("is-staff-active");
        container.classList.add("is-customer-active");
      }, 180);
    });
  });
};

const setupOpportunityCards = () => {
  document.querySelectorAll(".opportunity-cards").forEach((container) => {
    const cards = [...container.querySelectorAll(".opportunity-card")];
    if (!cards.length) return;

    let activeIndex = 0;
    let sequenceTimer;
    let pointerInside = false;
    const endHoldDelay = 400;
    const hoverLoopDelay = 1000;
    const compactCardsMedia = window.matchMedia("(max-width: 760px)");
    const isCompactCards = () => compactCardsMedia.matches;

    const clearSequenceTimer = () => {
      window.clearTimeout(sequenceTimer);
      sequenceTimer = undefined;
    };

    const markVideoReady = (card) => {
      card.classList.add("is-video-ready");
    };

    const isCardVideoReady = (card) => {
      const video = card.querySelector(".opportunity-card-video");
      return Boolean(video && video.readyState >= 2);
    };

    const areAllVideosReady = () => cards.every((card) => card.classList.contains("is-video-ready"));

    const getNextReadyIndex = (startIndex) => {
      for (let offset = 0; offset < cards.length; offset += 1) {
        const candidateIndex = (startIndex + offset) % cards.length;
        if (cards[candidateIndex].classList.contains("is-video-ready")) return candidateIndex;
      }

      return -1;
    };

    const stopCardVideo = (card) => {
      const video = card.querySelector(".opportunity-card-video");
      card.classList.remove("is-video-active", "is-sequence-active");
      if (!video) return;

      video.onended = null;
      video.pause();
    };

    const playCardVideo = (card, { sequence = false } = {}) => {
      if (isCompactCards() && !sequence) return;

      const video = card.querySelector(".opportunity-card-video");
      if (!video) return;

      cards.forEach((item) => {
        if (item !== card) stopCardVideo(item);
      });

      video.loop = false;
      video.muted = true;
      video.playsInline = true;
      video.playbackRate = 2.4;
      video.onended = sequence
        ? () => {
            sequenceTimer = window.setTimeout(() => {
              if (!pointerInside && card.classList.contains("is-sequence-active")) {
                playSequence(activeIndex + 1);
              }
            }, endHoldDelay);
          }
        : () => {
            sequenceTimer = window.setTimeout(() => {
              if (pointerInside && card.classList.contains("is-video-active")) {
                video.currentTime = 0;
                video.play().catch(() => {});
              }
            }, hoverLoopDelay);
          };

      if (isCardVideoReady(card)) {
        markVideoReady(card);
        video.currentTime = 0;
        window.requestAnimationFrame(() => {
          card.classList.add("is-video-active");
          card.classList.toggle("is-sequence-active", sequence);
          video.play().catch(() => {});
        });
      } else {
        card.classList.add("is-video-active");
        card.classList.toggle("is-sequence-active", sequence);
        video.load();
      }
    };

    const playSequence = (startIndex = activeIndex) => {
      clearSequenceTimer();
      if (pointerInside) return;

      if (!areAllVideosReady()) return;

      const nextIndex = getNextReadyIndex(startIndex);
      if (nextIndex < 0) return;

      activeIndex = nextIndex;
      const card = cards[activeIndex];
      playCardVideo(card, { sequence: true });
    };

    cards.forEach((card) => {
      const video = card.querySelector(".opportunity-card-video");
      if (!video) return;

      const handleReady = () => {
        markVideoReady(card);
        if (card.classList.contains("is-video-active")) {
          video.currentTime = 0;
          video.play().catch(() => {});
        }
        if (!pointerInside && !sequenceTimer && areAllVideosReady()) playSequence(activeIndex);
      };

      if (video.readyState >= 2) {
        handleReady();
      } else {
        video.addEventListener("loadeddata", handleReady, { once: true });
        video.addEventListener("canplay", handleReady, { once: true });
      }
    });

    cards.forEach((card, index) => {
      card.addEventListener("mouseenter", () => {
        if (isCompactCards()) return;

        pointerInside = true;
        activeIndex = index;
        clearSequenceTimer();
        playCardVideo(card);
      });
    });

    container.addEventListener("mouseleave", () => {
      pointerInside = false;
      if (!isCompactCards()) cards.forEach(stopCardVideo);

      playSequence(activeIndex + 1);
    });

    compactCardsMedia.addEventListener("change", () => {
      pointerInside = false;
      clearSequenceTimer();
      cards.forEach(stopCardVideo);
      playSequence(activeIndex);
    });

    playSequence(0);
  });
};

const setupDesignExplorationMedia = () => {
  const mediaItems = [...document.querySelectorAll(".design-exploration-media")];
  const intervalDuration = 4000;

  mediaItems.forEach((media) => {
    const imageStage = media.querySelector(".design-exploration-image-stage") || media;
    const pagination = media.querySelector(".design-exploration-pagination") || media;
    const images = [...imageStage.querySelectorAll("img")];
    if (images.length < 2) return;

    const mobileZoomMedia = window.matchMedia("(max-width: 530px)");
    const zoomScale = 2.18;
    let activeIndex = images.findIndex((image) => image.classList.contains("is-active"));
    let progressFrameId;
    let rotationStartedAt = 0;
    let remainingDuration = intervalDuration;
    let isVisible = true;
    let activeZoomPointerId;
    let zoomFrameId;
    let pendingZoomPoint;
    const carousel = document.createElement("div");
    const tooltipLabels = ["Drafts", "Wireframes"];
    const controls = images.map((image, index) => {
      const button = document.createElement("button");
      const tooltip = document.createElement("span");
      const imageLabel = image.alt || `image ${index + 1}`;
      const tooltipLabel = tooltipLabels[index] || imageLabel;

      button.className = "design-exploration-carousel-button";
      button.type = "button";
      button.setAttribute("aria-label", `Show ${imageLabel}`);
      tooltip.className = "design-exploration-carousel-tooltip";
      tooltip.textContent = tooltipLabel;
      tooltip.setAttribute("aria-hidden", "true");
      button.append(tooltip);
      carousel.append(button);

      return button;
    });

    if (activeIndex < 0) activeIndex = 0;
    images.forEach((image, index) => {
      image.classList.add("design-exploration-image");
      image.classList.toggle("is-active", index === activeIndex);
      image.draggable = false;
    });

    carousel.className = "design-exploration-carousel";
    carousel.style.setProperty("--carousel-count", images.length);
    carousel.style.setProperty("--carousel-gap-total", `${(images.length - 1) * 14}px`);
    pagination.append(carousel);

    const setProgress = (durationRemaining) => {
      const progressPercent = ((intervalDuration - durationRemaining) / intervalDuration) * 100;

      controls.forEach((control, index) => {
        control.style.setProperty(
          "--rotation-progress",
          index === activeIndex ? `${progressPercent}%` : "0%",
        );
      });
    };

    const resetProgress = (timestamp = window.performance.now()) => {
      rotationStartedAt = timestamp;
      remainingDuration = intervalDuration;
      setProgress(remainingDuration);
    };

    const syncControls = () => {
      controls.forEach((control, index) => {
        const isActive = index === activeIndex;

        control.classList.toggle("is-active", isActive);
        control.setAttribute("aria-current", String(isActive));
      });
    };

    const resetZoom = () => {
      activeZoomPointerId = undefined;
      window.cancelAnimationFrame(zoomFrameId);
      zoomFrameId = undefined;
      pendingZoomPoint = undefined;
      imageStage.classList.remove("is-touch-zooming");
      imageStage.style.removeProperty("--exploration-zoom-scale");
      imageStage.style.removeProperty("--exploration-zoom-x");
      imageStage.style.removeProperty("--exploration-zoom-y");
    };

    const setActiveImage = (nextIndex, timestamp = window.performance.now()) => {
      resetZoom();
      activeIndex = (nextIndex + images.length) % images.length;
      images.forEach((image, index) => {
        image.classList.toggle("is-active", index === activeIndex);
      });
      syncControls();
      resetProgress(timestamp);
    };

    const stopRotation = () => {
      window.cancelAnimationFrame(progressFrameId);
      progressFrameId = undefined;
    };

    const updateProgress = (timestamp) => {
      const elapsed = timestamp - rotationStartedAt;

      remainingDuration = Math.max(0, intervalDuration - elapsed);
      setProgress(remainingDuration);

      if (remainingDuration <= 0) {
        setActiveImage(activeIndex + 1, timestamp);
      }

      progressFrameId = window.requestAnimationFrame(updateProgress);
    };

    const startRotation = () => {
      if (progressFrameId || !isVisible) return;

      rotationStartedAt = window.performance.now() - (intervalDuration - remainingDuration);
      progressFrameId = window.requestAnimationFrame(updateProgress);
    };

    const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

    const applyZoomFromPoint = (point) => {
      const rect = imageStage.getBoundingClientRect();
      const pointX = clamp(point.clientX - rect.left, 0, rect.width);
      const pointY = clamp(point.clientY - rect.top, 0, rect.height);

      imageStage.style.setProperty("--exploration-zoom-scale", zoomScale);
      imageStage.style.setProperty("--exploration-zoom-x", `${pointX * (1 - zoomScale)}px`);
      imageStage.style.setProperty("--exploration-zoom-y", `${pointY * (1 - zoomScale)}px`);
    };

    const syncZoomFromPointer = (event, { immediate = false } = {}) => {
      pendingZoomPoint = {
        clientX: event.clientX,
        clientY: event.clientY,
      };

      if (immediate) {
        window.cancelAnimationFrame(zoomFrameId);
        zoomFrameId = undefined;
        applyZoomFromPoint(pendingZoomPoint);
        return;
      }

      if (zoomFrameId) return;

      zoomFrameId = window.requestAnimationFrame(() => {
        zoomFrameId = undefined;
        if (pendingZoomPoint) applyZoomFromPoint(pendingZoomPoint);
      });
    };

    const syncTooltipFromPointer = (event) => {
      if (!mobileZoomMedia.matches || event.pointerType !== "mouse") return;

      const rect = imageStage.getBoundingClientRect();
      const pointX = clamp(event.clientX - rect.left, 0, rect.width);
      const pointY = clamp(event.clientY - rect.top, 0, rect.height);

      imageStage.style.setProperty("--exploration-tooltip-x", `${pointX}px`);
      imageStage.style.setProperty("--exploration-tooltip-y", `${pointY}px`);
      imageStage.classList.add("is-hover-tooltip-visible");
    };

    const hideTooltip = () => {
      imageStage.classList.remove("is-hover-tooltip-visible");
    };

    const preventMobileImageMenu = (event) => {
      if (!mobileZoomMedia.matches) return;

      event.preventDefault();
    };

    const startZoom = (event) => {
      if (!mobileZoomMedia.matches || activeZoomPointerId !== undefined) return;

      activeZoomPointerId = event.pointerId;
      stopRotation();
      imageStage.setPointerCapture?.(event.pointerId);
      imageStage.classList.add("is-touch-zooming");
      hideTooltip();
      syncZoomFromPointer(event, { immediate: true });
    };

    const moveZoom = (event) => {
      syncTooltipFromPointer(event);
      if (event.pointerId !== activeZoomPointerId) return;

      syncZoomFromPointer(event);
    };

    const endZoom = (event) => {
      if (event.pointerId !== activeZoomPointerId) return;

      imageStage.releasePointerCapture?.(event.pointerId);
      resetZoom();
      startRotation();
    };

    controls.forEach((control, index) => {
      control.addEventListener("click", () => {
        setActiveImage(index);
        startRotation();
      });
    });

    imageStage.addEventListener("pointerdown", startZoom);
    imageStage.addEventListener("pointerenter", syncTooltipFromPointer);
    imageStage.addEventListener("pointermove", moveZoom);
    imageStage.addEventListener("pointerleave", hideTooltip);
    imageStage.addEventListener("pointerup", endZoom);
    imageStage.addEventListener("pointercancel", endZoom);
    imageStage.addEventListener("contextmenu", preventMobileImageMenu);
    imageStage.addEventListener("dragstart", preventMobileImageMenu);
    imageStage.addEventListener("lostpointercapture", () => {
      if (activeZoomPointerId === undefined) return;

      resetZoom();
      startRotation();
    });
    mobileZoomMedia.addEventListener?.("change", () => {
      if (mobileZoomMedia.matches) return;

      resetZoom();
      startRotation();
    });

    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        ([entry]) => {
          isVisible = Boolean(entry?.isIntersecting);

          if (isVisible) {
            startRotation();
            return;
          }

          if (rotationStartedAt) {
            remainingDuration = Math.max(0, intervalDuration - (window.performance.now() - rotationStartedAt));
            setProgress(remainingDuration);
          }
          stopRotation();
        },
        { threshold: 0.2 },
      );

      observer.observe(media);
    }

    syncControls();
    setProgress(remainingDuration);
    startRotation();
  });
};

const setupAvailabilityExploration = () => {
  document.querySelectorAll("[data-exploration-controls]").forEach((panel) => {
    const buttons = [...panel.querySelectorAll("[data-exploration-view]")];
    if (!buttons.length) return;

    const setView = (view) => {
      panel.dataset.explorationState = view;
      panel.classList.toggle("is-availability-option-selected", view === "final");
      buttons.forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.explorationView === view));
      });
      panel.querySelectorAll("[data-exploration-option-label]").forEach((label) => {
        label.textContent = label.dataset[`${view}Label`] || label.dataset.mapLabel;
      });
    };

    buttons.forEach((button) => {
      button.addEventListener("click", () => setView(button.dataset.explorationView));
    });
    setView(buttons[0].dataset.explorationView);
  });
};

const setupsolutionShowcase = () => {
  const showcase = document.querySelector("[data-solution-showcase]");
  if (!showcase) return;

  const panels = [...showcase.querySelectorAll("[data-solution-panel]")];

  if (!panels.length) return;

  const setPanelActiveView = (panel, view) => {
    const currentView = panel.dataset.activeView;
    const toggles = [...panel.querySelectorAll(".solution-view-toggle")];

    panel.dataset.activeView = view;
    panel.querySelectorAll("[data-solution-view-toggle]").forEach((button) => {
      const isActive = button.dataset.solutionViewToggle === view;
      button.classList.toggle("is-active", isActive);
      button.setAttribute("aria-pressed", String(isActive));
    });

    if (currentView && currentView !== view) {
      toggles.forEach((toggle) => {
        toggle.classList.remove("is-switching");
        window.requestAnimationFrame(() => {
          toggle.classList.add("is-switching");
        });
      });
    }
  };

  panels.forEach((panel) => {
    const viewButtons = [...panel.querySelectorAll("[data-solution-view-toggle]")];

    if (viewButtons.length) {
      setPanelActiveView(panel, panel.dataset.activeView || "tobe");
    }

    panel.querySelectorAll("[data-solution-video]").forEach((video) => {
      const stack = video.closest(".solution-phone-screen-stack");
      const frame = video.closest(".solution-comparison-frame");
      const button = frame?.querySelector("[data-solution-video-toggle]");
      const replayButton = frame?.querySelector("[data-solution-video-replay]");
      if (!stack || !button || !replayButton) return;

      const getRange = () => {
        const startTime = Number.parseFloat(video.dataset.startTime) || 0;
        const requestedEndTime = Number.parseFloat(video.dataset.endTime);
        const endTime = Number.isFinite(requestedEndTime)
          ? Math.min(requestedEndTime, video.duration || requestedEndTime)
          : video.duration;

        return { startTime, endTime };
      };

      const seekToStart = () => {
        const { startTime } = getRange();
        const maxStartTime = Number.isFinite(video.duration) && video.duration > 0
          ? Math.max(0, video.duration - 0.05)
          : startTime;
        video.currentTime = Math.min(startTime, maxStartTime);
      };

      const syncVideoButton = () => {
        const isPlaying = !video.paused && !video.ended;
        const { startTime } = getRange();
        const hasStarted = isPlaying || video.currentTime > startTime + 0.01;

        stack.classList.toggle("is-video-playing", isPlaying);
        stack.classList.toggle("has-video-started", hasStarted);
        button.classList.toggle("is-playing", isPlaying);
        button.setAttribute("aria-label", isPlaying ? "Pause solution video" : "Play solution video");
        button.setAttribute("aria-pressed", String(isPlaying));
      };

      button.addEventListener("click", () => {
        if (!video.paused && !video.ended) {
          video.pause();
          return;
        }

        const { startTime, endTime } = getRange();
        if (
          video.currentTime < startTime
          || (Number.isFinite(endTime) && video.currentTime >= endTime)
        ) {
          seekToStart();
        }

        video.play().catch(syncVideoButton);
        syncVideoButton();
      });

      replayButton.addEventListener("click", () => {
        seekToStart();
        video.play().catch(syncVideoButton);
        syncVideoButton();
      });

      video.addEventListener("play", syncVideoButton);
      video.addEventListener("pause", syncVideoButton);
      video.addEventListener("ended", syncVideoButton);
      video.addEventListener("loadedmetadata", () => {
        seekToStart();
        syncVideoButton();
      });
      video.addEventListener("timeupdate", () => {
        const { endTime } = getRange();
        if (!Number.isFinite(endTime) || video.currentTime < endTime) return;

        seekToStart();
        video.play().catch(syncVideoButton);
      });
      if (video.readyState >= 1) seekToStart();
      syncVideoButton();
    });

    viewButtons.forEach((button) => {
      button.addEventListener("click", () => {
        setPanelActiveView(panel, button.dataset.solutionViewToggle);
      });
    });
  });

  const videos = [...showcase.querySelectorAll("[data-solution-video]")];
  const section = showcase.closest("#solution") || showcase;
  const setVideosPlaying = (shouldPlay) => {
    videos.forEach((video) => {
      if (!shouldPlay) {
        video.pause();
        return;
      }

      const startTime = Number.parseFloat(video.dataset.startTime) || 0;
      const requestedEndTime = Number.parseFloat(video.dataset.endTime);
      const endTime = Number.isFinite(requestedEndTime)
        ? Math.min(requestedEndTime, video.duration || requestedEndTime)
        : video.duration;

      if (
        video.currentTime < startTime
        || (Number.isFinite(endTime) && video.currentTime >= endTime)
      ) {
        video.currentTime = startTime;
      }

      video.play().catch(() => {});
    });
  };

  if ("IntersectionObserver" in window) {
    const solutionObserver = new IntersectionObserver(
      ([entry]) => setVideosPlaying(entry.isIntersecting),
      { threshold: 0.2 },
    );

    solutionObserver.observe(section);
  } else {
    setVideosPlaying(true);
  }
};

const getProjectOverviewTarget = () => document.getElementById("project-overview");
const overviewSnapOffset = 0;

const getOverviewScrollY = () => {
  const target = getProjectOverviewTarget();
  if (!target) return window.scrollY;

  return Math.max(0, target.getBoundingClientRect().top + window.scrollY - overviewSnapOffset);
};

const easeOverviewSnap = (progress) => 1 - Math.pow(1 - progress, 4);

const animateToProjectOverview = () => {
  const targetY = getOverviewScrollY();
  const startY = window.scrollY;
  const distance = targetY - startY;

  if (Math.abs(distance) < 4) {
    syncDetailNav();
    syncActiveToc();
    return;
  }

  const duration = Math.min(840, Math.max(560, Math.abs(distance) * 0.7));
  let startTime;

  overviewSnapAnimating = true;
  root.classList.add("is-overview-snapping");

  const tick = (timestamp) => {
    startTime ??= timestamp;

    const progress = Math.min((timestamp - startTime) / duration, 1);
    const easedProgress = easeOverviewSnap(progress);

    window.scrollTo(0, startY + distance * easedProgress);

    if (progress < 1) {
      window.requestAnimationFrame(tick);
      return;
    }

    window.scrollTo(0, targetY);
    overviewSnapAnimating = false;
    root.classList.remove("is-overview-snapping");
    syncDetailNav();
    syncActiveToc();
  };

  window.requestAnimationFrame(tick);
};

const shouldSnapToProjectOverview = (deltaY) => {
  const target = getProjectOverviewTarget();
  if (!canUseOverviewSnap.matches || !target || overviewSnapTriggered || deltaY <= 0) return false;

  const targetY = getOverviewScrollY();
  const hasRoomToSnap = window.scrollY < targetY - 24;

  return hasRoomToSnap;
};

const triggerProjectOverviewSnap = (event) => {
  if (event?.cancelable) event.preventDefault();

  overviewSnapTriggered = true;
  animateToProjectOverview();
};

const handleInitialWheelSnap = (event) => {
  if (overviewSnapAnimating && event.cancelable) {
    event.preventDefault();
    return;
  }

  if (!shouldSnapToProjectOverview(event.deltaY)) return;

  triggerProjectOverviewSnap(event);
};

const handleInitialTouchStart = (event) => {
  touchStartY = event.touches?.[0]?.clientY || 0;
};

const handleInitialTouchMove = (event) => {
  const touchY = event.touches?.[0]?.clientY || touchStartY;
  const deltaY = touchStartY - touchY;

  if (overviewSnapAnimating && event.cancelable) {
    event.preventDefault();
    return;
  }

  if (!shouldSnapToProjectOverview(deltaY)) return;

  triggerProjectOverviewSnap(event);
};

const handleInitialKeyboardSnap = (event) => {
  const snapKeys = ["ArrowDown", "PageDown", " ", "Spacebar"];

  if (!snapKeys.includes(event.key) || !shouldSnapToProjectOverview(1)) return;

  triggerProjectOverviewSnap(event);
};

const jumpToTocTarget = (target) => {
  const startY = window.scrollY;
  const scrollMarginTop = Number.parseFloat(
    window.getComputedStyle(target).scrollMarginTop,
  ) || 0;
  const maxScrollY = Math.max(0, root.scrollHeight - window.innerHeight);
  const targetY = Math.min(
    maxScrollY,
    Math.max(0, target.getBoundingClientRect().top + startY - scrollMarginTop),
  );

  window.scrollTo({
    top: targetY,
    behavior: reducedMotionMedia.matches ? "auto" : "smooth",
  });
};

// Store Finder operational problem: the exact count never reaches the app, so customers call.
const setupOperationalProblemScene = () => {
  const $ = (id) => document.getElementById(id);
  const stage = $('opStage');
  if (!stage) return;
  const row = $('opRow'), replay = $('opReplay');
  const digit = $('opDigit'), qty = $('opQty'), scan = $('opScan'), tap = $('opTap'), focusItem = $('opFocusItem');
  const vague = $('opVague'), phone = $('opPhone'), zoom = $('opZoom'), callsEl = $('opCalls'), callName = $('opCallName');
  const dataLine = $('opDataLine'), lostLine = $('opLostLine'), lostMaskPath = $('opLostMaskPath');
  const callLine = $('opCallLine'), callMaskPath = $('opCallMaskPath');
  const packet = $('opPacket'), breakMark = $('opBreakMark');
  const calls = [...stage.querySelectorAll('.op-call')].reverse();
  const callCount = $('opCallCount');
  const img = phone.querySelector('img');
  const SRC = { x: 56, y: 446, w: 284, h: 28 };   // stock copy in the 440px source image
  const TOTAL = 9600;                             // ms, last beat of the side-by-side timeline
  const TOTAL_PAN = 13600;                        // ms, last beat when panning
  const drawn = [dataLine, lostMaskPath, callMaskPath];
  let timers = [];
  const at = (ms, fn) => timers.push(setTimeout(fn, ms));
  // positions in the row's own (unzoomed) px, so they match the SVG and inline styles
  const box = (el) => {
    const a = el.getBoundingClientRect(), b = row.getBoundingClientRect();
    const k = b.width / row.offsetWidth || 1;
    return { l: (a.left - b.left) / k, t: (a.top - b.top) / k, r: (a.right - b.left) / k, b: (a.bottom - b.top) / k, w: a.width / k, h: a.height / k, cx: ((a.left + a.right) / 2 - b.left) / k, cy: ((a.top + a.bottom) / 2 - b.top) / k };
  };
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const P = p => `${p.x} ${p.y}`;

  const SCENE_W = 780;                 // unscaled width of card + gap + phone
  let panTarget = 'store', lastWidth = 0;

  // Shrink with the column; when it gets too small to read, keep the scale
  // and pan between the store and the consumer instead of stacking them.
  function fit() {
    const w = stage.clientWidth;
    let pad = w >= 900 ? 80 : w <= 560 ? 40 : 40 + ((w - 560) / 340) * 40;
    let scale = Math.min(0.8, (w - pad * 2) / SCENE_W);
    const panning = scale < 0.6;
    if (panning) { pad = 24; scale = Math.min(0.75, (w - 48) / 400); }
    stage.style.setProperty('--op-pad-x', `${pad}px`);
    stage.style.setProperty('--op-scale', scale);
    stage.classList.toggle('op-pan', panning);
  }

  function pan(target = panTarget) {
    panTarget = target;
    if (!stage.classList.contains('op-pan')) { stage.style.setProperty('--op-pan', '0px'); return; }
    const el = { store: callsEl.parentElement, mid: row.querySelector('.op-link'), consumer: phone }[target];
    const k = row.getBoundingClientRect().width / row.offsetWidth || 1;
    const pad = parseFloat(getComputedStyle(stage).paddingLeft);
    const offset = (stage.clientWidth / 2 - pad - box(el).cx * k) / k;
    stage.style.setProperty('--op-pan', `${offset}px`);
  }

  function layout() {
    const q = box(qty), v = box(vague), ph = box(phone), col = box(callsEl.parentElement), nm = box(callName);

    // magnifier over the stock copy
    const scale = zoom.offsetWidth / SRC.w;
    zoom.style.backgroundImage = `url("${img.currentSrc || img.src}")`;
    zoom.style.backgroundSize = `${440 * scale}px auto`;
    zoom.style.backgroundPosition = `${-SRC.x * scale}px ${-SRC.y * scale + (zoom.offsetHeight - SRC.h * scale) / 2}px`;
    zoom.style.left = (v.cx - zoom.offsetWidth / 2) + 'px';
    zoom.style.top = (v.cy - zoom.offsetHeight / 2) + 'px';

    // S-curve between the stock count and the magnified copy; each side draws toward the middle
    const A = { x: q.r + 18, y: q.cy }, B = { x: v.cx - zoom.offsetWidth / 2 - 6, y: v.cy };
    const mx = (A.x + B.x) / 2, C1 = { x: mx, y: A.y }, C2 = { x: mx, y: B.y };
    const m01 = mid(A, C1), m12 = mid(C1, C2), m23 = mid(C2, B), mA = mid(m01, m12), mB = mid(m12, m23), M = mid(mA, mB);
    dataLine.setAttribute('d', `M${P(A)} C${P(m01)} ${P(mA)} ${P(M)}`);
    lostLine.setAttribute('d', `M${P(M)} C${P(mB)} ${P(m23)} ${P(B)}`);
    lostMaskPath.setAttribute('d', `M${P(B)} C${P(m23)} ${P(mB)} ${P(M)}`);
    breakMark.setAttribute('transform', `translate(${P(M)})`);

    // banner sits level with the caller name; a straight line joins them
    const bannerH = calls[0].offsetHeight;
    callsEl.style.top = (nm.cy - col.t - bannerH / 2 - 16) + 'px';
    const bannerRight = col.cx + callsEl.offsetWidth / 2;
    const lineY = nm.cy - 16;   // middle of the front banner
    const S = { x: ph.l - 8, y: lineY }, E = { x: bannerRight + 8, y: lineY };
    callLine.setAttribute('d', `M${P(S)} L${P(E)}`);
    callMaskPath.setAttribute('d', `M${P(S)} L${P(E)}`);

    drawn.forEach(p => { const len = p.getTotalLength(); p.dataset.len = len; p.style.strokeDasharray = `${len} ${len}`; });
  }

  function draw(path, dur, onFrame, done) {
    const len = +path.dataset.len, start = performance.now();
    (function step(now) {
      const t = Math.min((now - start) / dur, 1), e = 1 - Math.pow(1 - t, 3);
      path.style.strokeDashoffset = len * (1 - e);
      onFrame && onFrame(e);
      if (t < 1) requestAnimationFrame(step); else done && done();
    })(start);
  }
  const hide = p => { p.style.strokeDashoffset = p.dataset.len || 9999; };
  const show = p => { p.style.strokeDashoffset = 0; };

  function progress(total) {
    replay.classList.remove('op-running', 'op-done');
    const ring = replay.querySelector('.op-ring rect');
    ring.setAttribute('x', .75); ring.setAttribute('y', .75);
    ring.setAttribute('width', replay.offsetWidth - 1.5); ring.setAttribute('height', replay.offsetHeight - 1.5);
    ring.setAttribute('rx', (replay.offsetHeight - 1.5) / 2);
    replay.style.setProperty('--total', total + 'ms');
    void replay.offsetWidth; replay.classList.add('op-running');
  }

  function bumpCount(n) {
    callCount.textContent = n;
    callCount.classList.remove('op-bump'); void callCount.offsetWidth; callCount.classList.add('op-bump');
  }

  function reset() {
    timers.forEach(clearTimeout); timers = [];
    stage.classList.remove('op-requested', 'op-broken', 'op-cleared', 'op-counted', 'op-zoomed', 'op-hmm', 'op-point', 'op-pressed', 'op-gone', 'op-dial', 'op-oncall', 'op-ringing');
    calls.forEach(c => c.classList.remove('op-in'));
    digit.textContent = '5'; callCount.textContent = '1'; qty.classList.remove('op-tick'); focusItem.classList.remove('op-focus');
    packet.style.opacity = 0;
    drawn.forEach(hide);
  }

  function play() {
    fit(); layout(); reset(); pan('store');
    if (reducedMotionMedia.matches) {
      digit.textContent = '4'; drawn.forEach(show);
      stage.classList.add('op-broken', 'op-cleared', 'op-dial', 'op-oncall', 'op-ringing', 'op-requested'); callCount.textContent = '30+';
      calls.forEach(c => c.classList.add('op-in'));
      replay.classList.add('op-done');
      return;
    }
    const panning = stage.classList.contains('op-pan');
    const total = panning ? TOTAL_PAN : TOTAL;
    progress(total);

    const scanned = () => { scan.classList.remove('op-beep'); void scan.offsetWidth; scan.classList.add('op-beep'); focusItem.classList.add('op-focus'); };
    const counted = () => { digit.textContent = '4'; digit.classList.remove('op-roll'); void digit.offsetWidth; digit.classList.add('op-roll'); stage.classList.add('op-counted'); };
    // the exact count and "a possibility" draw toward each other and never meet
    const connect = () => {
      packet.style.opacity = 1;
      draw(dataLine, 1000, (e) => {
        const p = dataLine.getPointAtLength(+dataLine.dataset.len * e);
        packet.setAttribute('cx', p.x); packet.setAttribute('cy', p.y);
      }, () => { packet.style.opacity = 0; stage.classList.add('op-broken'); });
      draw(lostMaskPath, 1000);
    };
    const tapNumber = () => { stage.classList.add('op-pressed', 'op-dial'); tap.classList.remove('op-go'); void tap.offsetWidth; tap.classList.add('op-go'); };
    // calls land on the store; the badge climbs while banners stack, then staff ask to hide the number
    const ring = (t) => {
      at(t, () => { draw(callMaskPath, 600); stage.classList.add('op-ringing'); calls[0].classList.add('op-in'); });
      at(t + 800, () => calls[1].classList.add('op-in'));
      at(t + 1400, () => calls[2].classList.add('op-in'));
      [2, 4, 7, 11, 16, 22, 27].forEach((n, i) => at(t + 300 + i * 260, () => bumpCount(n)));
      at(t + 300 + 7 * 260, () => bumpCount('30+'));
      at(t + 2400, () => stage.classList.add('op-requested'));
    };

    at(400, scanned);
    at(650, counted);

    if (!panning) {
      at(1300, () => { stage.classList.add('op-zoomed'); connect(); });
      at(1700, () => focusItem.classList.remove('op-focus'));
      at(2700, () => stage.classList.add('op-hmm'));
      at(4100, () => stage.classList.remove('op-hmm'));
      at(4300, () => stage.classList.remove('op-zoomed', 'op-counted'));
      at(4300, () => stage.classList.add('op-cleared'));
      at(4600, () => stage.classList.add('op-point'));
      at(5400, tapNumber);
      at(5580, () => stage.classList.remove('op-pressed'));
      at(5800, () => stage.classList.add('op-gone'));
      at(6100, () => stage.classList.add('op-oncall'));
      ring(6500);
    } else {
      // store count -> the vague copy in the app -> the gap between them -> back to the app
      at(1400, () => { focusItem.classList.remove('op-focus'); pan('consumer'); });
      at(2100, () => stage.classList.add('op-zoomed'));
      at(3000, () => pan('mid'));
      at(3700, connect);
      at(5300, () => pan('consumer'));
      // back on the app, the customer is left guessing
      at(6000, () => stage.classList.add('op-hmm'));
      at(7400, () => stage.classList.remove('op-hmm'));
      at(7600, () => { stage.classList.remove('op-zoomed', 'op-counted'); stage.classList.add('op-cleared'); });
      at(7900, () => stage.classList.add('op-point'));
      at(8700, tapNumber);
      at(8880, () => stage.classList.remove('op-pressed'));
      at(9100, () => stage.classList.add('op-gone'));
      at(9400, () => stage.classList.add('op-oncall'));
      at(9700, () => pan('store'));
      ring(9800);
    }
    at(total, () => { replay.classList.remove('op-running'); replay.classList.add('op-done'); });
  }

  const refit = () => {
    if (stage.clientWidth === lastWidth) return;
    lastWidth = stage.clientWidth;
    const state = stage.className;
    fit(); layout(); pan();
    if (state.includes('op-broken')) [dataLine, lostMaskPath].forEach(show);
    if (state.includes('op-ringing')) show(callMaskPath);
  };
  new ResizeObserver(refit).observe(stage);
  replay.addEventListener('click', play);
  Promise.all([document.fonts.ready, img.complete ? null : new Promise(r => img.onload = r)]).then(() => {
    fit(); layout(); reset(); pan('store');
    new IntersectionObserver((entries, io) => {
      if (entries[0].isIntersecting) { play(); io.disconnect(); }
    }, { threshold: 0.35 }).observe(stage);
  });
};

applyTheme(localStorage.getItem("portfolio-theme") || "light");
setupAffectedUserActiveState();
setupAffectedUserVideos();
setupProblemFindingVideos();
setupOperationalProblemScene();
setupOpportunityCards();
setupAvailabilityExploration();
setupsolutionShowcase();
syncDetailNav();
syncActiveToc();

themeToggle?.addEventListener("click", () => {
  triggerThemeLineSwap();
  applyTheme(root.dataset.theme === "dark" ? "light" : "dark");
});

document.querySelectorAll("[data-coming-soon-cta]").forEach((button) => {
  button.addEventListener("click", () => {
    trackComingSoonCta(button.dataset.comingSoonCta);
  });
});

tocLinks.forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();

    const id = link.getAttribute("href")?.slice(1);
    const target = id === "project-overview"
      ? document.body
      : id
        ? document.getElementById(id)
        : null;

    if (!id || !target) return;

    setActiveToc(id);
    jumpToTocTarget(target);
  });
});

window.addEventListener(
  "scroll",
  () => {
    syncDetailNav();
    syncActiveToc();
  },
  { passive: true },
);

window.addEventListener("wheel", handleInitialWheelSnap, { passive: false });
window.addEventListener("touchstart", handleInitialTouchStart, { passive: true });
window.addEventListener("touchmove", handleInitialTouchMove, { passive: false });
window.addEventListener("keydown", handleInitialKeyboardSnap);
window.addEventListener("resize", syncActiveToc);
