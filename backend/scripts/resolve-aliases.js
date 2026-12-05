const fs = require("fs");
const path = require("path");

const distDir = path.resolve(__dirname, "..", "dist");
const aliases = {
  "@config/": "config/",
  "@modules/": "modules/",
  "@middleware/": "middleware/",
  "@utils/": "utils/",
  "@types-local/": "types/",
};

function walk(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      let src = fs.readFileSync(full, "utf8");
      let changed = false;
      for (const [prefix, targetBase] of Object.entries(aliases)) {
        const escaped = prefix.replace("/", "\\/");
        const re = new RegExp(`require\\((["'])${escaped}([^"']+)\\1\\)`, "g");
        src = src.replace(re, (_m, quote, subpath) => {
          changed = true;
          const absTarget = path.join(distDir, targetBase, subpath);
          let rel = path.relative(path.dirname(full), absTarget).split(path.sep).join("/");
          if (!rel.startsWith(".")) rel = "./" + rel;
          return `require(${quote}${rel}${quote})`;
        });
      }
      if (changed) {
        fs.writeFileSync(full, src, "utf8");
      }
    }
  }
}

walk(distDir);
