import { baseURL } from "../../config/config";

// Images uploaded to the backend are stored as "/uploads/..."; resolve them against the API
// host (the origin baseURL points at) so the same DB value works in every environment.
const API_ORIGIN = baseURL.replace(/\/public_app.*$/, "");

export const resolveImage = (url) => (url && url.startsWith("/") ? API_ORIGIN + url : url);
