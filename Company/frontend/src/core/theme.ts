/** Light unless this visitor picked dark. Runs before the first paint (see app/layout.tsx), so it never flashes. */
export const themeScript = `(function(){try{document.documentElement.classList.toggle("dark",localStorage.getItem("theme")==="dark")}catch(e){}})()`;
