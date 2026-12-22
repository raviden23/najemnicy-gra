'use strict';
module.exports=`
main.hex-mockup{width:min(100%,1500px);max-width:none;margin:auto;color:#fbf1d2;background:#1d2723;font-family:system-ui,sans-serif}
.hex-mockup *{box-sizing:border-box}
.hex-mockup .table-head,.table-queue{display:flex;align-items:center;gap:.55rem;flex-wrap:wrap;padding:.4rem .8rem;background:#2b3b31}
.hex-mockup .table-head h1{font-size:1.55rem;margin:0;flex:1;min-width:12rem}
.battle-select{position:relative}.battle-select[open]{background:#2b3b31;z-index:4}.battle-select summary,.table-log summary,.table-credits summary{cursor:pointer}
.table-queue .queue-piece{display:inline-grid;place-items:center;width:2.15rem;height:2.15rem;border-radius:.35rem;background:#365f82;border:1px solid #bcd3dc}
.table-queue .queue-piece.enemy{background:#8d3e36;border-color:#f4b6a2}.queue-piece[aria-current]{outline:2px solid #ffe18c}.queue-current{min-width:9rem;margin-right:.25rem}
.table-play{display:grid;grid-template-columns:minmax(0,1fr) minmax(245px,300px);gap:.8rem;padding:.55rem}
.table-field{display:flex;align-items:flex-start;justify-content:center;min-width:0;padding:.15rem;background:#192822;border-radius:.4rem}
.table-board{position:relative;width:min(100%,calc(var(--fit)*min(65vh,640px)));max-width:100%}
.table-side{min-width:0;background:#2b3b31;padding:.65rem;overflow-wrap:anywhere;border-radius:.4rem}
.table-hud h2{font-size:1.04rem}.table-hud p,.table-log p{font-size:.9rem;margin:.32rem 0}
.table-actions,.table-log,.table-credits{border-top:1px solid #66745e;margin-top:.45rem;padding-top:.45rem}
.table-credits{padding:.5rem .8rem;font-size:.8rem}.table-credits a{display:inline-block;margin-right:.6rem;color:#f6dc9a}
.table-hex,.hex-mockup button.table-hex{position:absolute;display:grid;place-items:center;margin:0;padding:0;border:0;border-radius:0;clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%);color:#fff4e6;font-size:clamp(8px,1vw,13px)}
.table-hex.ground-grass,.hex-mockup button.ground-grass{background-color:#3e623f;background-image:repeating-linear-gradient(125deg,transparent 0 10px,#557648 11px 12px,transparent 14px 20px)}
.table-hex.ground-stone,.hex-mockup button.ground-stone{background-color:#776c58;background-image:repeating-linear-gradient(142deg,#948774 0 3px,transparent 4px 11px),repeating-linear-gradient(28deg,transparent 0 9px,#504c42 10px 13px)}
.table-hex.ground-wall,.hex-mockup button.ground-wall{background-color:#6c6b52;background-image:linear-gradient(transparent 44%,#cbc3a3 45% 64%,transparent 66%),repeating-linear-gradient(110deg,transparent 0 12px,#414838 12px 15px)}
.table-hex.ground-rock,.hex-mockup button.ground-rock{background-color:#4e5157;background-image:conic-gradient(from 28deg at 53% 43%,#afb1b6,#676a71,#373c42,#afb1b6)}
.table-hex.ground-hill,.hex-mockup button.ground-hill{background-color:#6e7b43;background-image:repeating-radial-gradient(ellipse at 50% 85%,transparent 0 7px,#99a65a 8px 10px,transparent 12px 16px)}
.table-hex.ground-water,.hex-mockup button.ground-water{background-color:#275871;background-image:repeating-linear-gradient(20deg,transparent 0 7px,#56849b 9px 10px,transparent 13px 20px)}
.table-terrain-legend{display:flex;flex-wrap:wrap;align-items:center;gap:.2rem .4rem;padding:.3rem .8rem;background:#23352b;font-size:.83rem}
.table-terrain-swatch{display:inline-block;width:1.1rem;height:.72rem;border:1px solid #a6bf9a;border-radius:.26rem;background-color:#486c43}
.table-hex.table-decor-puddle,.hex-mockup button.table-decor-puddle,.table-terrain-swatch.table-decor-puddle{background-image:radial-gradient(ellipse at 52% 55%,#83bbbc 0 18%,#437f89 21% 36%,transparent 39%),repeating-linear-gradient(24deg,transparent 0 10px,#557648 11px 12px,transparent 14px 20px)}
.table-hex.table-decor-gravel,.hex-mockup button.table-decor-gravel,.table-terrain-swatch.table-decor-gravel{background-image:radial-gradient(circle at 35% 35%,#c8bf9b 0 1px,transparent 2px),radial-gradient(circle at 68% 62%,#d1c8ab 0 1px,transparent 2px),radial-gradient(ellipse at 52% 55%,#899372 0 32%,transparent 36%);background-size:11px 9px,13px 11px,100% 100%}
.table-hex.walkable{box-shadow:inset 0 0 0 4px #a9f580,inset 0 0 22px #8acf4d}.table-hex.targetable{box-shadow:inset 0 0 0 4px #ff8b77,inset 0 0 22px #ec7653}
.table-hex.spell-area::before,.table-hex.effect-field::before{content:"";position:absolute;inset:15%;border:2px dashed #dbbbff;border-radius:50%;pointer-events:none}
.table-hex.effect-field::before{border-style:solid;background:#b594fa39;border-color:#ffe09d}
.table-hex.table-route,.hex-mockup button.table-hex:focus-visible{box-shadow:inset 0 0 0 5px #fce089}
.table-piece{position:relative;display:flex;align-items:center;flex-direction:column;justify-content:center;width:58%;height:63%;border-radius:50% 50% 39% 39%;background:#284f6d;border:1px solid #cfe0ec;color:#fff5da;box-shadow:0 2px 5px #0008}
.table-piece.enemy{background:#82392e;border-color:#ffd8c0}
.table-active .table-piece{outline:2px solid #ffe49a}.piece-icon{display:block;width:64%;height:57%;pointer-events:none}
.piece-icon svg{display:block;width:100%;height:100%}.queue-piece .piece-icon{width:70%;height:70%}
.piece-hp,.piece-morale{width:66%;height:4px;margin:1px;background:#222;border-radius:3px;overflow:hidden}
.piece-hp span,.piece-morale span{display:block;height:100%;width:100%;background:#b9e185}
.piece-morale span{background:#edc978}.piece-facing{position:absolute;right:-12%;top:39%;color:#ffebbe}
.piece-state{position:absolute;right:-10%;top:0;width:30%;height:30%;background:#373532;border-radius:100%;color:#efd393}
.piece-brace{top:28%;background:#47362b;color:#e7e0b0}
.piece-spell{top:27%;background:#4b3271;color:#f0d4ff}
.piece-combo{position:absolute;top:-8%;left:-6%;background:#75509d;color:white;border:1px solid #edc2ff;padding:0 .15em;border-radius:30%}
.table-float-stack{position:absolute;inset:25% 7%;z-index:3;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:1px;pointer-events:none}
.table-float{display:block;line-height:1.05;font-size:min(.75rem,1vw);white-space:nowrap;padding:0 .16em;color:#fff;background:#392719ee;border-radius:.2rem;animation:rise .95s ease-out;text-shadow:0 1px 2px black}
.table-float-compact{display:none}
@keyframes rise{from{opacity:.25}to{opacity:1}}
.table-choice-mark{position:absolute;z-index:2;left:18%;top:26%;color:white;font-size:1.25em;line-height:1;text-shadow:0 1px 2px #14201a;pointer-events:none}.table-confirm{border-color:#ffe589;background:#4b5934}
.table-group-legend{display:flex;flex-wrap:wrap;gap:.45rem .85rem;padding:.35rem .8rem;background:#25382e}
.table-group-row{display:grid;grid-template-columns:auto 1fr;gap:.1rem .35rem;align-items:center}
.table-group-row small{grid-column:2}
.table-group-symbol{display:inline-grid;place-items:center;border:1px solid #f9e3af;border-radius:.2em;background:#392719;color:#fff3d5;font-weight:700;padding:0 .22em}
.table-piece-group{position:absolute;left:-9%;bottom:2%;line-height:1.08}
.table-wall-glyph,.table-level{position:absolute;color:#fff6d8;text-shadow:0 1px 2px #191b11;background:#263126;border-radius:.18em;padding:0 .2em;font-size:.82em;pointer-events:none}
.table-wall-glyph{top:13%;left:29%}.table-level{top:14%;right:27%}
.table-ray-marker,.table-intercept-marker{position:absolute;z-index:2;pointer-events:none;border-radius:.2em;padding:0 .2em;font-weight:700}
.table-ray-marker{right:14%;top:35%;color:#fffde1;background:#80501b;border:1px solid #ffdf9c}
.table-intercept-marker{left:12%;bottom:13%;color:#fff6db;background:#752f4c;border:1px solid #ffd4e4}
.hex-mockup .table-turn-jump{position:absolute;z-index:8;top:.25rem;left:.25rem}
.hex-mockup .table-turn-jump:not(:focus-visible){width:1px;height:1px;padding:0;overflow:hidden;white-space:nowrap;clip-path:inset(50%);pointer-events:none}
@media (max-width:850px){.table-float{font-size:min(.66rem,1.6vw)}.table-float-full,.table-float:not(:last-child){display:none}.table-float-compact{display:inline}.table-play{grid-template-columns:minmax(0,1fr)}.table-board{width:100%}.table-side{max-width:100%}}
@media (prefers-reduced-motion:reduce){.table-float{animation:none}}
`;
