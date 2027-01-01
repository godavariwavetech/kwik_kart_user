import api from "../axios";

// Visitor Home ("Dress 2 Impress", 2026-12-24) -- kwikkart_backend public_app/routes/visitor.js.
// banners: Super Admin / Admin / exhibition / contest / store banners in one list ({ key, source, title, image, link }).
export const banners = () => api.get("/visitor/banners");
// "Dress to Impress": contests of exhibitions AND of the caller's stores, each with `action` like Discovery Home.
export const contests = () => api.get("/visitor/contests");
// My Score Board: { scoreboards: [contest + `entry` { entry_code, photo_url, votes_count, rank, status }] }, finished contests too.
export const myScoreboards = () => api.get("/visitor/my-scoreboards");
// My Stores: { store_types, joined, recommended }.
export const myStores = () => api.get("/visitor/my-stores");
// Recommend a store. body: { store_name, business_name, contact_person, mobile, phone?, place_id?, place_name?,
//   formatted_address?, latitude?, longitude?, store_type_id? }. 409 = already recommended.
export const recommendStore = (body) => api.post("/my/recommended-stores", body);
