export const siteConfig = {
  name: "sxPanel",
  url: "https://sxpanel.org",
  title: "sxPanel | txAdmin Alternative for FiveM & RedM Servers",
  description:
    "sxPanel is a free, txAdmin-based admin panel for FiveM and RedM servers. Manage players, monitor performance and run console commands from your browser.",
  tagline: "The control room for your FiveM & RedM server",
  discord: "https://discord.gg/hUM3pQeGFc",
  github: "https://github.com/Snipzil/sxpanel",
  releases: "https://github.com/Snipzil/sxpanel/releases",
} as const

export type SiteConfig = typeof siteConfig
