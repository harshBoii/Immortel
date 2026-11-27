// Framer code component: "Ask AI about your brand" footer row.
// In Framer: Assets → Code → New component → paste this file, then drag "Ask AI" into your footer
// and set the Site key (Immortel → Ask AI → Widget setup). Alternative: Site settings → Custom code → End of <body>.
import { addPropertyControls, ControlType } from "framer"
import { useEffect, useRef } from "react"

export default function AskAI({ siteKey, appUrl }: { siteKey: string; appUrl: string }) {
    const ref = useRef<HTMLDivElement>(null)
    useEffect(() => {
        if (!siteKey || !ref.current || typeof window === "undefined") return
        if (document.querySelector('script[data-immortel-framer]')) return
        const id = "immortel-ask-ai-anchor"
        ref.current.id = id
        const s = document.createElement("script")
        s.src = `${(appUrl || "https://immortel.vercel.app").replace(/\/$/, "")}/widget/ask-ai.js`
        s.async = true
        s.dataset.siteKey = siteKey
        s.dataset.anchor = `#${id}`
        s.dataset.immortelFramer = "1"
        document.body.appendChild(s)
    }, [siteKey, appUrl])
    return <div ref={ref} style={{ width: "100%", minHeight: 76 }} />
}

addPropertyControls(AskAI, {
    siteKey: { type: ControlType.String, title: "Site key", placeholder: "pk_…" },
    appUrl: { type: ControlType.String, title: "Immortel URL", defaultValue: "https://immortel.vercel.app" },
})
