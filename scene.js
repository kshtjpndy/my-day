"use strict";
/* The coach: a soft light, without a face, that has the colours of the hour. */
const SVG = "http://www.w3.org/2000/svg";
function shape(parent, tag, attributes) {
  const node = parent.appendChild(document.createElementNS(SVG, tag));
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

/* Its mood is a class on the element around it: listening, thinking or speaking. The colours are set in style.css. */
let lights = 0;
function drawSun(box) {
  const id = `light-${lights++}`, svg = shape(box, "svg", { viewBox: "0 0 200 200", "aria-hidden": "true" }), defs = shape(svg, "defs", {});
  const fade = (name, stops, at = {}) => { const node = shape(defs, "radialGradient", { id: `${id}-${name}`, ...at }); stops.forEach(([offset, className, opacity = 1]) => shape(node, "stop", { offset, class: className, "stop-opacity": opacity })); return `url(#${id}-${name})`; };
  const body = fade("body", [["0", "glow-1"], ["0.55", "glow-2"], ["1", "glow-3"]], { cx: "0.35", cy: "0.28", r: "0.85" });
  const warm = fade("warm", [["0", "glow-1", 0.95], ["1", "glow-1", 0]]), deep = fade("deep", [["0", "glow-3", 0.75], ["1", "glow-3", 0]]);
  shape(shape(defs, "clipPath", { id: `${id}-edge` }), "circle", { cx: 100, cy: 100, r: 72 });
  shape(svg, "circle", { cx: 100, cy: 100, r: 86, class: "halo" });
  const ball = shape(svg, "g", { class: "disc" }), inside = shape(ball, "g", { "clip-path": `url(#${id}-edge)` });
  shape(inside, "circle", { cx: 100, cy: 100, r: 72, fill: body });
  const drift = shape(inside, "g", { class: "drift" });
  shape(drift, "ellipse", { cx: 72, cy: 70, rx: 62, ry: 46, fill: warm }); shape(drift, "ellipse", { cx: 134, cy: 136, rx: 58, ry: 48, fill: deep });
}

/* Morning, day, evening or night: the top of the page and the coach take its colours. */
function daylight() {
  const hour = new Date().getHours();
  document.documentElement.dataset.light = hour < 5 || hour >= 21 ? "night" : hour < 11 ? "morning" : hour < 17 ? "day" : "evening";
}
