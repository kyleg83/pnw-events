// Conservative suppression. Never delete events or alter existing IDs/saved references.
export function qualityReason(e) {
  const title=String(e.title||'').trim(), group=e.source_group||e.sourceGroup||'', source=e.source||'';
  const desc=String(e.description||e.desc||''), url=String(e.url||'');
  if(!title || /^(?:local event|untitled|event|tbd|calendar|upcoming events)$/i.test(title))return 'placeholder';
  if(/\b(?:cancelled|canceled|cancellation)\b/i.test(title))return 'cancelled';
  if(group==='Libraries' && /^(?:(?:all (?:wcls )?libraries|(?:.+ )?library|all branches|(?:.+ )?branch)\s+(?:closes?\b|closed\b|closing\b)|closing early\b|closed (?:for|on|early|today)\b)/i.test(title))return 'closure';
  if(['High Schools','Local Colleges','Schools & Colleges'].includes(group) && (/^(?:christmas break|holiday break|statutory holiday|school (?:is )?closed|campus (?:is )?closed)\b/i.test(title) || /^(?:new year['’]s (?:day|eve)|christmas day|boxing day|family day|canada day|bc day|good friday|easter monday|victoria day)$/i.test(title)&&/\b(?:closed|statutory holiday)\b/i.test(desc)))return 'calendar-notice';
  if(source==='Massey Theatre'&&/^Massey Theatre$/i.test(title)&&/\/venue\/massey-theatre\/?(?:[?#]|$)/i.test(url))return 'venue-placeholder';
  return '';
}
