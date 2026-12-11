/* ================= start ================= */
document.head.appendChild(pickStyle);
document.head.appendChild(pushStyle);
document.head.appendChild(toolStyle);
document.head.appendChild(kfSheet);
document.head.appendChild(twSheet);
document.documentElement.appendChild(host);
applyDark();
twLoad();
buildTools();
setTab(UI.tab);
applyOpen();
notesBar();
renderNotes();
loadNotes();
loadDesigns();
setInterval(loadNotes, 4000);
