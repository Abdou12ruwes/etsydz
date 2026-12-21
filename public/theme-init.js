(function() {
  try {
    var s = localStorage.getItem("etsydz-theme");
    var d = s === "dark" || (s !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    if (d) {
      document.documentElement.classList.add("dark");
      document.documentElement.style.colorScheme = "dark";
    }
  } catch (e) {}
})();