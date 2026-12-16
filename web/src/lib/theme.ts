// Theme choice: "system" follows the device; "light"/"dark" override it.
// The same logic runs as an inline script before first paint (THEME_SCRIPT),
// so the page never flashes the wrong theme.

export type ThemePref = "system" | "light" | "dark";
export const THEME_STORAGE_KEY = "pfc.theme";
export const THEME_COLORS = { light: "#f2f2ec", dark: "#0e0f0c" } as const;

export function applyTheme(pref: ThemePref) {
  const dark = pref === "dark" || (pref === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  const theme = dark ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
  themeMeta().setAttribute("content", THEME_COLORS[theme]);
}

// One theme-color tag, owned by this module (the layout declares none).
function themeMeta() {
  let m = document.querySelector('meta[name="theme-color"]');
  if (!m) {
    m = document.createElement("meta");
    m.setAttribute("name", "theme-color");
    document.head.appendChild(m);
  }
  return m;
}

export const THEME_SCRIPT = `(function(){
var K=${JSON.stringify(THEME_STORAGE_KEY)},C=${JSON.stringify(THEME_COLORS)},m=matchMedia("(prefers-color-scheme: dark)");
function a(){var p;try{p=localStorage.getItem(K)}catch(e){}
var t=p==="dark"||(p!=="light"&&m.matches)?"dark":"light";
document.documentElement.dataset.theme=t;
var e=document.querySelector('meta[name="theme-color"]');
if(!e){e=document.createElement("meta");e.name="theme-color";document.head.appendChild(e)}
e.setAttribute("content",C[t]);}
a();m.addEventListener("change",a);})();`;
