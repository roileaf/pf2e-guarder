import { waitingText } from "../domain/intercept.js";
import { escapeHtml } from "./prompt.js";

// Banners for Intercept Attack decisions other people are making, by request id.
const banners = new Map();

function container() {
  let element = document.getElementById("pf2e-guarder-waiting");
  if (!element) {
    element = document.createElement("div");
    element.id = "pf2e-guarder-waiting";
    element.className = "pf2e-guarder-waiting";
    document.body.append(element);
  }
  return element;
}

/**
 * Tell this user that damage is on hold while a guardian decides about Intercept Attack. It is not a
 * window: nothing to click, and it leaves on its own when the decision is in (or `timeout` runs out).
 */
export function showWaiting({ requestId, allyName, guardians = [], timeout = 30 }) {
  hideWaiting(requestId);
  const element = document.createElement("div");
  element.className = "guarder-waiting";
  element.setAttribute("role", "status");
  element.innerHTML = `<i class="fa-solid fa-hourglass-half fa-fade"></i>
    <span>${escapeHtml(waitingText({ allyName, guardians }))}</span>
    <div class="guarder-timer" style="--guarder-timeout: ${Number(timeout) || 30}s"><span></span></div>`;
  container().append(element);
  // The requesting client dismisses it; the timer only covers a client that went away.
  const timer = setTimeout(() => hideWaiting(requestId), ((Number(timeout) || 30) + 12) * 1000);
  banners.set(requestId, { element, timer });
}

export function hideWaiting(requestId) {
  const banner = banners.get(requestId);
  if (!banner) return;
  clearTimeout(banner.timer);
  banner.element.remove();
  banners.delete(requestId);
}
