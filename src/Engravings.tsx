import seal from './seal.png?inline'

// Frame the supplied stamp without the white margins. Screen blends ink with the theme.
export function Seal() {
  return (
    <span className="bookplate" aria-hidden="true">
      <svg viewBox="400 355 578 567" width="100%" height="100%">
        <image href={seal} width="1278" height="1231" />
      </svg>
    </span>
  )
}
