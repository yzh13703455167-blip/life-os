import { defineConfig } from "vite";
export default defineConfig({
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem,key,cer,zip}",
        "**/.git/**",
        "**/.local/**",
        "**/signing-key",
        "**/db/**",
      ],
    },
  },
});
