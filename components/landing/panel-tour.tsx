"use client"

import Image from "next/image"
import { useState } from "react"
import overview from "@/public/docs/overview.webp"
import insights from "@/public/docs/insights.webp"
import consoleShot from "@/public/docs/live-console.webp"
import menu from "@/public/docs/menu-main.webp"

const views = [
  {
    label: "Overview",
    image: overview,
    alt: "Server overview with resource usage and connected players",
  },
  {
    label: "Insights",
    image: insights,
    alt: "Player activity and server memory over time",
  },
  {
    label: "Console",
    image: consoleShot,
    alt: "Live FXServer output and command prompt",
  },
  {
    label: "In game",
    image: menu,
    alt: "In-game staff menu with player and server controls",
  },
]

export function PanelTour() {
  const [active, setActive] = useState(views[1])

  return (
    <div className="mt-8 w-full">
      <div
        role="group"
        aria-label="Panel screenshots"
        className="mb-5 flex flex-wrap justify-center gap-1"
      >
        {views.map((view) => (
          <button
            key={view.label}
            type="button"
            aria-pressed={active === view}
            onClick={() => setActive(view)}
            className="cursor-pointer rounded-md px-2 py-3 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-white/5 aria-pressed:text-blue-300 sm:px-4 sm:text-sm"
          >
            {view.label}
          </button>
        ))}
      </div>
      <a
        href={active.image.src}
        target="_blank"
        rel="noreferrer"
        aria-label={`Open full-size ${active.label} screenshot in a new tab`}
        className="block aspect-video cursor-zoom-in overflow-hidden rounded-xl border border-white/10 bg-black/30 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <Image
          key={active.label}
          src={active.image}
          alt={active.alt}
          loading="eager"
          unoptimized
          className="size-full object-contain"
        />
      </a>
    </div>
  )
}
