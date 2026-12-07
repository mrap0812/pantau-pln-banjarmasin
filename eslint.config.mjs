// Pemeriksaan statis modul browser: variabel yang belum diimpor/didefinisikan langsung ketahuan di CI.
import globals from "globals";
export default [{
  files: ["assets/js/**/*.js"],
  languageOptions: {ecmaVersion: 2023, sourceType: "module", globals: {...globals.browser, L: "readonly"}},
  rules: {"no-undef": "error", "no-unused-vars": ["error", {args: "none", caughtErrors: "none"}]},
}];
