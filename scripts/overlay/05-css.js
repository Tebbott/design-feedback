const SHELL_CSS = `
:host{all:initial;--a:${ACCENT};--bg:#fff;--bg2:#f4f4f6;--fg:#1c1c1f;--mute:#6a6a75;--line:#e4e4e9;--card:#fff;--hi:color-mix(in srgb,var(--a) 9%,var(--bg));--ok:#1a8a4a;--warn:#b7791f;--bad:#c33;--blue:#2563eb;color-scheme:light}
:host(.dk){--bg:#18181b;--bg2:#212125;--fg:#ececf0;--mute:#9b9ba7;--line:#303037;--card:#1e1e22;--ok:#3ecf80;--warn:#e0a93b;--bad:#ff6b6b;--blue:#6aa0ff;color-scheme:dark}
*{box-sizing:border-box}
[hidden]{display:none!important}
button,input,select,textarea{font:inherit;color:inherit}
button{cursor:pointer}
.side,.rail,.pop{font:13px/1.45 system-ui,-apple-system,"Segoe UI",Arial,sans-serif}

/* ---- shell ---- */
.side{position:fixed;top:0;right:0;bottom:0;width:var(--w,380px);max-width:100vw;background:var(--bg);color:var(--fg);border-left:1px solid var(--line);box-shadow:-10px 0 40px rgba(0,0,0,.14);display:flex;flex-direction:column;pointer-events:auto;transition:transform .28s cubic-bezier(.2,.8,.2,1)}
.side.shut{transform:translateX(104%);box-shadow:none;pointer-events:none}
.side.rs{transition:none}
.grip{position:absolute;left:-4px;top:0;bottom:0;width:8px;cursor:ew-resize;z-index:5}
.grip:hover,.grip.on{background:linear-gradient(90deg,transparent 3px,var(--a) 3px,var(--a) 5px,transparent 5px)}
.hd{display:flex;align-items:center;gap:8px;padding:10px 10px 8px 14px}
.hd b{font-size:14px;letter-spacing:.01em}
.logo{width:10px;height:10px;border-radius:50%;background:var(--a);box-shadow:0 0 0 3px color-mix(in srgb,var(--a) 25%,transparent)}
.vp{font-size:11px;color:var(--mute);font-variant-numeric:tabular-nums;background:var(--bg2);padding:2px 7px;border-radius:99px}
.sp{flex:1}
.ib{display:grid;place-items:center;width:28px;height:28px;border:0;border-radius:6px;background:transparent;color:var(--mute)}
.ib:hover{background:var(--bg2);color:var(--fg)}
.menu{margin:0 10px 6px;padding:8px 10px;background:var(--bg2);border-radius:8px;font-size:12px}
.menu label{display:flex;align-items:center;gap:8px;padding:3px 0;cursor:pointer}
.menu p{margin:6px 0 0;color:var(--mute);line-height:1.6}
.menu kbd{font:11px ui-monospace,Consolas,monospace;background:var(--bg);border:1px solid var(--line);border-radius:4px;padding:0 4px}
.tabs{display:flex;gap:2px;padding:0 8px;border-bottom:1px solid var(--line)}
.tab{position:relative;display:flex;align-items:center;gap:6px;padding:9px 10px;border:0;background:transparent;color:var(--mute);font-weight:600;font-size:12.5px;border-bottom:2px solid transparent;margin-bottom:-1px}
.tab:hover{color:var(--fg)}
.tab[aria-selected=true]{color:var(--fg);border-bottom-color:var(--a)}
.bd{font-style:normal;min-width:17px;height:17px;padding:0 5px;border-radius:9px;background:var(--a);color:#fff;font-size:10.5px;display:inline-grid;place-items:center;font-weight:700}
.bd:empty{display:none}
.panes{flex:1;min-height:0;display:flex;flex-direction:column}
.pane{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;display:flex;flex-direction:column}
.pane[hidden]{display:none}
.rail{position:fixed;right:0;top:42%;pointer-events:auto;display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 7px;border:1px solid var(--line);border-right:0;border-radius:10px 0 0 10px;background:var(--bg);color:var(--fg);box-shadow:-4px 4px 18px rgba(0,0,0,.18);transition:transform .2s,opacity .2s}
.rail:hover{background:var(--bg2)}
.rail.hide{transform:translateX(110%);opacity:0;pointer-events:none}
.rail .logo{margin:2px 0}
.rail .bd{margin-top:2px}

/* ---- on-page marks ---- */
.hl{position:fixed;border:2px solid var(--a);background:color-mix(in srgb,var(--a) 10%,transparent);pointer-events:none;border-radius:3px}
.hl.tw{border-color:var(--blue);background:color-mix(in srgb,var(--blue) 10%,transparent)}
.hl span,.selbox span{position:absolute;left:-2px;top:-26px;background:var(--a);color:#fff;font:11.5px/1 system-ui,sans-serif;padding:5px 8px;border-radius:4px;white-space:nowrap;max-width:70vw;overflow:hidden;text-overflow:ellipsis}
.hl.tw span,.selbox span{background:var(--blue)}
.hl.low span,.selbox.low span{top:auto;bottom:-26px}
.selbox{position:fixed;border:2px solid var(--blue);pointer-events:none;border-radius:2px}
.mbox{position:fixed;border:0 solid rgba(246,178,107,.45);pointer-events:none}
.pbox{position:fixed;border:0 solid rgba(147,196,125,.5);pointer-events:none}
.flash{position:fixed;pointer-events:none;border:3px solid var(--a);border-radius:4px;box-shadow:0 0 0 6px color-mix(in srgb,var(--a) 25%,transparent)}
.banner{position:fixed;left:calc(50% - var(--sw,0px)/2);top:12px;transform:translateX(-50%);pointer-events:none;background:#202020;color:#fff;font:13px/1.2 system-ui,sans-serif;padding:8px 16px;border-radius:99px;box-shadow:0 8px 24px rgba(0,0,0,.3);white-space:nowrap}
.banner b{color:#ff8fcf}
.pin{position:fixed;pointer-events:auto;width:28px;height:28px;margin:-14px 0 0 -14px;border-radius:50%;background:var(--a);color:#fff;border:3px solid #fff;font:800 12px/1 system-ui,sans-serif;display:grid;place-items:center;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.4);transition:transform .15s}
.pin:hover{transform:scale(1.15)}.pin.done{background:#1a8a4a}.pin.draft{background:#202020}.pin.sel{outline:3px solid #202020;outline-offset:1px}.pin.new::after{content:"";position:absolute;right:-5px;top:-5px;width:10px;height:10px;border-radius:50%;background:#f5a524;border:2px solid #fff}
.lens{position:fixed;inset:0;pointer-events:none}
.gridov{position:fixed;inset:0;pointer-events:none;display:grid;align-content:stretch}
.gridov i{background:color-mix(in srgb,var(--a) 12%,transparent);border-left:1px solid color-mix(in srgb,var(--a) 35%,transparent);border-right:1px solid color-mix(in srgb,var(--a) 35%,transparent)}
.mk{position:fixed;pointer-events:none;border:2px solid var(--bad);background:rgba(204,51,51,.1)}
.mk.tap{border-color:#e0a93b;background:rgba(224,169,59,.14)}
.mk.con{border-color:#a855f7;background:rgba(168,85,247,.12)}

/* ---- shared widgets ---- */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:30px;padding:0 11px;border-radius:7px;border:1px solid var(--line);background:var(--card);font-weight:600;font-size:12.5px;white-space:nowrap}
.btn:hover{border-color:var(--a);color:var(--a)}
.btn.pri{background:var(--a);border-color:var(--a);color:#fff}
.btn.pri:hover{background:color-mix(in srgb,var(--a) 82%,#000);color:#fff}
.btn.on{background:var(--fg);color:var(--bg);border-color:var(--fg)}
.btn.dng:hover{border-color:var(--bad);color:var(--bad)}
.btn.sm{min-height:26px;padding:0 8px;font-size:12px}
.btn[disabled]{opacity:.4;pointer-events:none}
.seg{display:flex;border:1px solid var(--line);border-radius:7px;overflow:hidden;background:var(--card)}
.seg button{flex:1;min-height:26px;padding:0 8px;border:0;border-right:1px solid var(--line);background:transparent;font-size:12px;font-weight:600;color:var(--mute);white-space:nowrap}
.seg button:last-child{border-right:0}
.seg button:hover{color:var(--fg)}
.seg button[aria-pressed=true]{background:var(--fg);color:var(--bg)}
.chips{display:flex;flex-wrap:wrap;gap:5px}
.chp{min-height:24px;padding:0 9px;border-radius:99px;border:1px solid var(--line);background:var(--card);font-size:11.5px;font-weight:600;color:var(--mute)}
.chp:hover{border-color:var(--a);color:var(--a)}
.chp[aria-pressed=true]{background:var(--a);border-color:var(--a);color:#fff}
select,input[type=text],input[type=number],input:not([type]),textarea{background:var(--card);border:1px solid var(--line);border-radius:6px;padding:4px 7px;min-height:26px;color:var(--fg)}
select{padding-right:2px}
select:focus,input:focus,textarea:focus{outline:2px solid color-mix(in srgb,var(--a) 55%,transparent);outline-offset:0;border-color:var(--a)}
textarea{width:100%;min-height:74px;resize:vertical;line-height:1.4}
input[type=range]{accent-color:var(--a);width:100%;margin:0;height:18px}
input[type=checkbox]{accent-color:var(--a)}
.empty{margin:auto;padding:30px 24px;text-align:center;color:var(--mute);line-height:1.6}
.empty b{display:block;color:var(--fg);font-size:14px;margin-bottom:4px}
.sub{display:flex;align-items:center;justify-content:space-between;padding:0 12px 6px;font-size:12px;color:var(--mute)}
.chk{display:flex;align-items:center;gap:6px;cursor:pointer}
.bar{position:sticky;top:0;z-index:3;display:flex;gap:8px;align-items:center;padding:10px 12px 8px;background:var(--bg)}
.bar .seg{flex:1}
.bar .btn{flex:none}

/* ---- notes ---- */
.slot{padding:0 12px}
.compose{border:1px solid var(--a);border-radius:10px;padding:10px;margin-bottom:10px;background:var(--hi)}
.compose h5{margin:0 0 6px;font-size:12px;color:var(--a)}.compose h5 small{color:var(--mute);font-weight:500}
.compose .row,.na{display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap;margin-top:8px}
.err{color:var(--bad);font-size:12px;margin-top:6px}
.nlist{padding:0 12px 16px;display:flex;flex-direction:column;gap:8px}
.nc{border:1px solid var(--line);border-radius:10px;background:var(--card);overflow:hidden}
.nc.sel{border-color:var(--a);box-shadow:0 0 0 2px color-mix(in srgb,var(--a) 22%,transparent)}
.nh{display:flex;align-items:center;gap:9px;padding:9px 10px;cursor:pointer}
.nh:hover{background:var(--bg2)}
.pn{flex:none;width:24px;height:24px;border-radius:50%;background:var(--a);color:#fff;display:grid;place-items:center;font:800 11px/1 system-ui}
.pn.done{background:var(--ok)}
.nt{flex:1;min-width:0}
.nt b{display:block;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nt small{color:var(--mute);font-size:11px}
.cp{flex:none;font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:99px;background:var(--bg2);color:var(--mute);white-space:nowrap}
.cp.open{background:var(--hi);color:var(--a)}.cp.rep{background:rgba(224,169,59,.18);color:var(--warn)}.cp.done{background:rgba(26,138,74,.14);color:var(--ok)}.cp.wait{background:rgba(37,99,235,.12);color:var(--blue)}
.new{font-style:normal;font-size:10px;font-weight:800;color:#fff;background:#f5a524;border-radius:99px;padding:1px 6px}
.th{padding:0 10px 10px;display:flex;flex-direction:column;gap:6px}
.nc:not(.sel) .th .b:not(:last-child){display:none}
.nc:not(.sel) .b .tx{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.b{padding:7px 10px;border-radius:9px;white-space:pre-wrap;word-break:break-word;font-size:13px;background:var(--bg2);position:relative}
.b.me{background:var(--hi)}
.b .who{display:block;font-size:10.5px;font-weight:700;color:var(--mute);margin-bottom:1px;text-transform:uppercase;letter-spacing:.04em}
.b.claude .who{color:var(--ok)}
.b time{float:right;font-size:10.5px;color:var(--mute);font-weight:500}
.nx{padding:0 10px 10px}
.nx .meta{margin:0 0 8px;font:11px/1.4 ui-monospace,Consolas,monospace;color:var(--mute);word-break:break-all}
.nx details{margin:0 0 8px}.nx summary{cursor:pointer;font-size:12px;color:var(--mute)}
pre{margin:6px 0 0;padding:8px;background:var(--bg2);border-radius:6px;font:11px/1.45 ui-monospace,Consolas,monospace;white-space:pre-wrap;word-break:break-word;max-height:220px;overflow:auto}
.nx .na{justify-content:flex-start;margin-top:0}

/* ---- tweak pane ---- */
.twh{position:sticky;top:0;z-index:4;background:var(--bg);padding:8px 12px;border-bottom:1px solid var(--line);display:flex;flex-direction:column;gap:6px}
.tgt{display:flex;gap:6px;align-items:center;min-width:0}
.tgt select{flex:1;min-width:0;width:100%}
.tgt .ib{width:24px;height:24px;flex:none}
.tgt .btn{flex:none}
.crumbs{flex:1;min-width:0;display:flex;gap:2px;align-items:center;overflow-x:auto;scrollbar-width:none;font:11.5px ui-monospace,Consolas,monospace;color:var(--mute);white-space:nowrap}
.crumbs button{border:0;background:transparent;color:var(--mute);padding:2px 4px;border-radius:4px;font:inherit}
.crumbs button:hover{background:var(--bg2);color:var(--fg)}
.crumbs button.cur{color:var(--blue);font-weight:700}
.crumbs i{font-style:normal;opacity:.5}
.scope{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.scope select{width:100%}
.scope .full{grid-column:1/-1}
.hint{font-size:11.5px;color:var(--mute);margin:0}
.hint b{color:var(--fg)}
.hint.warn{color:var(--warn)}
.sec{border-bottom:1px solid var(--line)}
.sec>summary{display:flex;align-items:center;gap:8px;padding:10px 12px;cursor:pointer;font-weight:700;font-size:12.5px;list-style:none;user-select:none}
.sec>summary::-webkit-details-marker{display:none}
.sec>summary::before{content:"";width:7px;height:7px;border-right:2px solid var(--mute);border-bottom:2px solid var(--mute);transform:rotate(-45deg);transition:transform .15s;margin:0 3px 0 1px}
.sec[open]>summary::before{transform:rotate(45deg)}
.sec>summary:hover{background:var(--bg2)}
.sec>summary .bd{margin-left:auto}
.sec>.body{padding:2px 0 12px}
.ctl{display:grid;grid-template-columns:78px minmax(0,1fr) 18px;align-items:center;gap:4px 8px;padding:3px 12px;min-height:30px}
.ctl>label{font-size:12px;color:var(--mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;user-select:none}
.ctl.rng>label{cursor:ew-resize}
.ctl.mod>label{color:var(--fg);font-weight:600}
.ctl.mod>label::before{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--a);margin-right:5px;vertical-align:1px}
.rs{display:grid;place-items:center;width:18px;height:18px;border:0;background:transparent;color:var(--mute);padding:0;visibility:hidden;border-radius:4px}
.ctl.mod .rs{visibility:visible}
.rs:hover{color:var(--a);background:var(--bg2)}
.ctl.wide{display:block;padding:6px 12px}
.ctl.wide>.top{display:flex;align-items:center;justify-content:space-between;margin-bottom:5px}
.ctl.wide>.top label{font-size:12px;color:var(--mute)}
.ctl.wide.mod>.top label{color:var(--fg);font-weight:600}
.ctl.wide .rs{visibility:hidden}.ctl.wide.mod .rs{visibility:visible}
.r1{display:flex;align-items:center;gap:6px;min-width:0}
.r1 input[type=range]{flex:1;min-width:40px}
.num{width:62px;text-align:right;font-variant-numeric:tabular-nums;padding:3px 4px}
.un{width:46px;font-size:11.5px;padding:2px 0}
.ctl select.fw{width:100%}
.sw{width:26px;height:24px;padding:0;border:1px solid var(--line);border-radius:6px;background:none;cursor:pointer;flex:none}
.hex{width:92px;font:11.5px ui-monospace,Consolas,monospace}
.al{width:100%;min-width:30px}
.tk{width:14px;height:14px;border-radius:50%;border:1px solid rgba(128,128,128,.5);padding:0;flex:none}
.tk:hover{transform:scale(1.25)}
.tkrow{display:flex;gap:4px;flex-wrap:wrap;padding:0 12px 4px 98px}
.b4{display:grid;grid-template-columns:1fr 1fr 1fr;grid-template-rows:auto auto auto;gap:4px;align-items:center;justify-items:center;padding:2px 0}
.b4 .num{width:54px;text-align:center}
.b4 .lk{width:26px;height:26px;border:1px solid var(--line);border-radius:6px;background:var(--card);color:var(--mute);display:grid;place-items:center;padding:0}
.b4 .lk[aria-pressed=true]{background:var(--fg);color:var(--bg);border-color:var(--fg)}
.b4 .tl{grid-column:1}.b4 .t{grid-column:2}.b4 .tr{grid-column:3}
.b4 .l{grid-column:1;grid-row:2}.b4 .lk{grid-column:2;grid-row:2}.b4 .r{grid-column:3;grid-row:2}
.b4 .bl{grid-column:1;grid-row:3}.b4 .bm{grid-column:2;grid-row:3}.b4 .br{grid-column:3;grid-row:3}
.b4 span{font-size:10px;color:var(--mute);display:block;text-align:center;margin-top:-1px}
.mini{display:grid;grid-template-columns:62px minmax(0,1fr) 54px;gap:4px 8px;align-items:center;font-size:11.5px;color:var(--mute);margin-top:4px}
.mini .num{width:54px}
.lay{display:flex;gap:4px;align-items:center;margin:6px 0}
.lay button{min-width:24px}
.cmp{display:flex;align-items:center;gap:8px;font-size:12px}
.cmp .ok{color:var(--ok);font-weight:700}.cmp .no{color:var(--bad);font-weight:700}
.cmp .pv{width:34px;height:22px;border-radius:5px;display:grid;place-items:center;font-weight:800;font-size:12px;border:1px solid rgba(128,128,128,.4)}
.curve{display:block;margin:4px 0 0 auto;border:1px solid var(--line);border-radius:6px;background:var(--card)}
.twf{position:sticky;bottom:0;z-index:4;background:var(--bg);border-top:1px solid var(--line);padding:8px 10px;display:flex;flex-direction:column;gap:8px}
.twf .row{display:flex;gap:5px;flex-wrap:wrap}
.twf .row .btn{flex:1;min-width:0;padding:0 6px}
.chg{display:flex;align-items:center;gap:6px;padding:3px 12px;font:11.5px ui-monospace,Consolas,monospace}
.chg code{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--fg)}
.chg small{color:var(--mute)}
.chg button{border:0;background:transparent;color:var(--mute);padding:2px}
.chg button:hover{color:var(--bad)}
.tkn{padding:0}
.tknh{padding:2px 12px;font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--mute);margin-top:6px}
.fontp{font-size:11.5px}

/* ---- tools ---- */
.tool{display:grid;grid-template-columns:1fr auto;gap:2px 10px;align-items:center;padding:7px 12px;border-bottom:1px solid var(--line)}
.tool b{font-size:12.5px}.tool small{grid-column:1;color:var(--mute);font-size:11.5px;line-height:1.35}
.tool .sx{grid-column:1/-1;margin-top:5px;display:grid;grid-template-columns:70px 1fr 40px;gap:4px 8px;font-size:11.5px;color:var(--mute);align-items:center}
.tool .sx output{text-align:right;font-variant-numeric:tabular-nums}
.tool .res{grid-column:1/-1;margin-top:4px;font-size:11.5px}
.tool .res button{display:block;width:100%;text-align:left;border:0;background:transparent;padding:2px 0;color:var(--blue);font:11px ui-monospace,Consolas,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.th2{padding:12px 12px 4px;font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.07em;color:var(--mute)}
.swi{position:relative;width:34px;height:20px;appearance:none;-webkit-appearance:none;background:var(--line);border-radius:99px;cursor:pointer;transition:background .15s;margin:0}
.swi::after{content:"";position:absolute;left:2px;top:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:transform .15s}
.swi:checked{background:var(--a)}.swi:checked::after{transform:translateX(14px)}

/* ---- design pane ---- */
.dz{padding:12px;display:flex;flex-direction:column;gap:10px}
.dz .di{margin:0;font-size:12px;color:var(--mute)}.dz .di b{color:var(--bad)}.dz .di b.ok{color:var(--ok)}

/* ---- phones: the sidebar becomes a bottom sheet so the page stays visible above it ---- */
@media(max-width:640px){
.side{top:auto;left:0;width:100%;height:54vh;border-left:0;border-top:1px solid var(--line);box-shadow:0 -10px 40px rgba(0,0,0,.2)}
.side.shut{transform:translateY(104%)}
.grip{display:none}
.rail{top:auto;bottom:18px}
.banner{left:50%!important;top:8px}
.twh{padding:6px 10px}
}
`;
