// A Video Conference Try & Buy booking carries its Google Meet link at the START of the booking note
// (the note is capped at 300 chars server-side, so the link goes first): "Video conference link: <url>".
// splitMeetNote(note) -> { link, text } -- link is null for ordinary bookings, text is the note without it.
const PREFIX = 'Video conference link:';

export const meetNote = (link, note) => [`${PREFIX} ${link}`, note].filter(Boolean).join('\n');

export function splitMeetNote(note) {
  const s = String(note || '');
  const m = /Video conference link:\s*(https?:\/\/\S+)/i.exec(s);
  if (!m) return { link: null, text: s.trim() };
  return { link: m[1], text: s.replace(m[0], '').trim() };
}
