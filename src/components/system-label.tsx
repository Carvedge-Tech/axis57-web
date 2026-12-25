export function SystemIcon({ mac }: { mac: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="inline-block size-[1.1em] shrink-0 align-[-0.16em]"
    >
      {mac ? (
        <path
          d="M17.05 12.54c.03 3.64 3.19 4.85 3.23 4.87-.03.09-.51 1.73-1.67 3.42-1 1.46-2.04 2.91-3.67 2.94-1.6.03-2.12-.95-3.95-.95-1.84 0-2.41.92-3.93.98-1.57.06-2.77-1.57-3.78-3.02C1.23 17.8-.34 12.36 1.76 8.7c1.04-1.82 2.91-2.97 4.94-3 1.54-.03 3 1.04 3.95 1.04.94 0 2.72-1.29 4.59-1.1.78.03 2.98.31 4.4 2.39-.12.07-2.62 1.52-2.59 4.51ZM14.04 3.66C14.88 2.64 15.45 1.22 15.29 0c-1.21.05-2.67.8-3.53 1.81-.77.89-1.44 2.3-1.26 3.67 1.35.1 2.71-.69 3.54-1.82Z"
          transform="translate(1.4)"
        />
      ) : (
        <path d="M2 2h9v9H2zm11 0h9v9h-9zM2 13h9v9H2zm11 0h9v9h-9z" />
      )}
    </svg>
  )
}
export function SystemLabel({ mac }: { mac: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <SystemIcon mac={mac} />
      {mac ? 'Mac' : 'PC'}
    </span>
  )
}
