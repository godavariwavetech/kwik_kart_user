import api from "../axios";

// Gated on the `reports` module. `from`/`to` are YYYY-MM-DD and both optional — omitting
// them reports over everything.
export const getReport = (eventId, from, to) =>
  api.get(`/events/${eventId}/reports`, { params: { from, to } });
