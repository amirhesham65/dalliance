// The model makers' marks, from @lobehub/icons-static-svg 1.95.1 (MIT, (c) LobeHub), the same set the desktop app's
// model picker uses. The logos are trademarks of their owners. See THIRD_PARTY_NOTICES.md. Claude, Gemini, OpenAI,
// Grok and Kimi are inline so they can follow the text colour; the other colour marks are files in public/makers/.

/** Claude's spark in its orange, or in the text colour with `mono`, where it should sit back in the same tone as the text */
export function ClaudeLogo({ className = '', mono = false }: { className?: string; mono?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z" fill={mono ? 'currentColor' : '#D97757'} />
    </svg>
  )
}

/** Gemini's four-colour spark. Its gradient ids are prefixed so they can't clash with anything else on the page */
export function GeminiLogo({ className = '' }: { className?: string }) {
  const d = 'M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z'
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d={d} fill="#3186FF" />
      <path d={d} fill="url(#site-gemini-0)" />
      <path d={d} fill="url(#site-gemini-1)" />
      <path d={d} fill="url(#site-gemini-2)" />
      <defs>
        <linearGradient gradientUnits="userSpaceOnUse" id="site-gemini-0" x1="7" x2="11" y1="15.5" y2="12">
          <stop stopColor="#08B962" />
          <stop offset="1" stopColor="#08B962" stopOpacity="0" />
        </linearGradient>
        <linearGradient gradientUnits="userSpaceOnUse" id="site-gemini-1" x1="8" x2="11.5" y1="5.5" y2="11">
          <stop stopColor="#F94543" />
          <stop offset="1" stopColor="#F94543" stopOpacity="0" />
        </linearGradient>
        <linearGradient gradientUnits="userSpaceOnUse" id="site-gemini-2" x1="3.5" x2="17.5" y1="13.5" y2="12">
          <stop stopColor="#FABC12" />
          <stop offset=".46" stopColor="#FABC12" stopOpacity="0" />
        </linearGradient>
      </defs>
    </svg>
  )
}

/** OpenAI's mark in the text colour, so it reads in light and dark */
export function OpenAILogo({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" fillRule="evenodd" aria-hidden>
      <path d="M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z" />
    </svg>
  )
}

/** Grok's mark in the text colour, so it reads in light and dark */
function GrokLogo({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" fillRule="evenodd" aria-hidden>
      <path d="M9.27 15.29l7.978-5.897c.391-.29.95-.177 1.137.272.98 2.369.542 5.215-1.41 7.169-1.951 1.954-4.667 2.382-7.149 1.406l-2.711 1.257c3.889 2.661 8.611 2.003 11.562-.953 2.341-2.344 3.066-5.539 2.388-8.42l.006.007c-.983-4.232.242-5.924 2.75-9.383.06-.082.12-.164.179-.248l-3.301 3.305v-.01L9.267 15.292M7.623 16.723c-2.792-2.67-2.31-6.801.071-9.184 1.761-1.763 4.647-2.483 7.166-1.425l2.705-1.25a7.808 7.808 0 00-1.829-1A8.975 8.975 0 005.984 5.83c-2.533 2.536-3.33 6.436-1.962 9.764 1.022 2.487-.653 4.246-2.34 6.022-.599.63-1.199 1.259-1.682 1.925l7.62-6.815" />
    </svg>
  )
}

/** Kimi's mark in the text colour. Its colour version is a white K, which vanishes on a light chip */
function KimiLogo({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" fillRule="evenodd" aria-hidden>
      <path d="M21.846 0a1.923 1.923 0 110 3.846H20.15a.226.226 0 01-.227-.226V1.923C19.923.861 20.784 0 21.846 0z" />
      <path d="M11.065 11.199l7.257-7.2c.137-.136.06-.41-.116-.41H14.3a.164.164 0 00-.117.051l-7.82 7.756c-.122.12-.302.013-.302-.179V3.82c0-.127-.083-.23-.185-.23H3.186c-.103 0-.186.103-.186.23V19.77c0 .128.083.23.186.23h2.69c.103 0 .186-.102.186-.23v-3.25c0-.069.025-.135.069-.178l2.424-2.406a.158.158 0 01.205-.023l6.484 4.772a7.677 7.677 0 003.453 1.283c.108.012.2-.095.2-.23v-3.06c0-.117-.07-.212-.164-.227a5.028 5.028 0 01-2.027-.807l-5.613-4.064c-.117-.078-.132-.279-.028-.381z" />
    </svg>
  )
}

// Makers Dalliance Cloud offers beyond the big three, as the gateway's list showed them on 2026-11-28. Only ones a
// researcher may recognise; the full list is live and changes, so the page says "and more" rather than a count
const MORE: { name: string; src?: string; Mark?: typeof GrokLogo }[] = [
  { name: 'Qwen, from Alibaba', src: '/makers/qwen.svg' },
  { name: 'Grok, from xAI', Mark: GrokLogo },
  { name: 'Llama, from Meta', src: '/makers/meta.svg' },
  { name: 'Mistral', src: '/makers/mistral.svg' },
  { name: 'DeepSeek', src: '/makers/deepseek.svg' },
  { name: 'Kimi, from Moonshot', Mark: KimiLogo },
]

/** The other makers as a row of small overlapping marks, then "and more". Names are in each title and for screen readers */
export function MoreMakers({ className = '' }: { className?: string }) {
  return (
    <span className={`flex items-center gap-2.5 ${className}`}>
      <span className="flex -space-x-1.5">
        {MORE.map((m) => (
          <span key={m.name} title={m.name} className="grid size-7 place-items-center rounded-full bg-(--s-card) ring-1 ring-(--s-line)">
            {m.Mark ? <m.Mark className="size-4 text-(--s-ink)" /> : <img src={m.src} alt="" width={16} height={16} loading="lazy" decoding="async" className="size-4" />}
          </span>
        ))}
      </span>
      <span className="text-[13px] font-medium text-(--s-muted)">and more</span>
      <span className="sr-only">Also {MORE.map((m) => m.name.split(',')[0]).join(', ')} and more.</span>
    </span>
  )
}

// Every maker beyond the big three that Dalliance Cloud offered on 2026-11-28 (18 makers in all). The chip's count comes
// from this list, so update it when the gateway's list changes. Makers without a mark in the icon set get a monogram
const ALL_MORE: { name: string; maker: string; src?: string; Mark?: typeof GrokLogo }[] = [
  { name: 'Qwen', maker: 'Alibaba', src: '/makers/qwen.svg' },
  { name: 'Grok', maker: 'xAI', Mark: GrokLogo },
  { name: 'Llama', maker: 'Meta', src: '/makers/meta.svg' },
  { name: 'Mistral', maker: 'Mistral AI', src: '/makers/mistral.svg' },
  { name: 'DeepSeek', maker: 'DeepSeek', src: '/makers/deepseek.svg' },
  { name: 'Kimi', maker: 'Moonshot', Mark: KimiLogo },
  { name: 'Nova', maker: 'Amazon', src: '/makers/nova.svg' },
  { name: 'Nemotron', maker: 'Nvidia', src: '/makers/nvidia.svg' },
  { name: 'MiniMax', maker: 'MiniMax', src: '/makers/minimax.svg' },
  { name: 'GLM', maker: 'Z.ai', src: '/makers/glm.svg' },
  { name: 'Hunyuan', maker: 'Tencent', src: '/makers/hunyuan.svg' },
  { name: 'Ember', maker: 'Fireworks', src: '/makers/fireworks.svg' },
  { name: 'Inkling', maker: 'Thinking Machines' },
  { name: 'Ultramarine', maker: 'Paper Instruments' },
  { name: 'Particle', maker: 'Particle' },
]

function MakerMark({ m }: { m: (typeof ALL_MORE)[number] }) {
  if (m.Mark) return <m.Mark className="size-4 text-(--s-ink)" />
  if (m.src) return <img src={m.src} alt="" width={16} height={16} loading="lazy" decoding="async" className="size-4" />
  return <span className="text-[10px] font-semibold text-(--s-muted)">{m.maker[0]}</span>
}

/**
 * A "+15 more" chip that opens the rest of the makers on hover or keyboard focus (a tap focuses it on touch screens).
 * The panel is CSS only: group-hover and group-focus-within show it.
 */
export function MoreMakersChip() {
  return (
    <span className="group relative inline-flex">
      <button
        type="button"
        className="rounded-full bg-(--s-card) px-3 py-1 text-[13px] font-semibold text-(--s-ink) ring-1 ring-(--s-line) transition-colors hover:bg-(--s-tile)"
        aria-describedby="more-makers"
      >
        +{ALL_MORE.length} more
      </button>
      <span
        id="more-makers"
        role="tooltip"
        className="pointer-events-none invisible absolute right-0 bottom-full z-20 mb-3 w-[340px] translate-y-1 rounded-2xl bg-(--s-card) p-4 opacity-0 shadow-(--s-card-shadow) ring-1 ring-(--s-line) transition-[opacity,translate,visibility] duration-150 ease-out group-focus-within:pointer-events-auto group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 max-sm:right-auto max-sm:left-0"
      >
        <span className="block text-[11px] font-semibold tracking-[0.06em] text-(--s-muted) uppercase">Also included</span>
        <span className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
          {ALL_MORE.map((m) => (
            <span key={m.name} className="flex items-center gap-2.5">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-(--s-canvas) ring-1 ring-(--s-line)">
                <MakerMark m={m} />
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block text-[13px] font-medium text-(--s-ink)">{m.name}</span>
                <span className="block truncate text-[11px] text-(--s-muted)">{m.maker}</span>
              </span>
            </span>
          ))}
        </span>
      </span>
    </span>
  )
}
