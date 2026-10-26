import api from "../axios";

export const getPosts = (eventId, page = 1) =>
  api.get(`/events/${eventId}/posts`, { params: { page } });
// `media` is [{ image_url: "data:image/jpeg;base64,..." }] — the backend's media.js middleware
// walks one level into arrays and swaps each data URI for an S3 URL before the controller sees
// it, so there is no separate upload call and no multipart. Max 6, enforced both ends.
export const createPost = (eventId, content, media) =>
  api.post(`/events/${eventId}/posts`, { content, media });
export const toggleLike = (postId) => api.post(`/posts/${postId}/like`);
export const getComments = (postId) => api.get(`/posts/${postId}/comments`);
export const addComment = (postId, comment) => api.post(`/posts/${postId}/comments`, { comment });

// Admin (2026-07-31). `getManaged` returns hidden posts too, unlike the devotee feed which
// only ever sees status 1.
export const getManaged = (eventId, page = 1) =>
  api.get(`/events/${eventId}/posts/manage`, { params: { page } });
export const createAnnouncement = (eventId, content, media) =>
  api.post(`/events/${eventId}/posts`, { content, is_announcement: true, media });
export const updatePost = (id, payload) => api.put(`/posts/${id}`, payload);
export const setStatus = (id, status) => api.put(`/posts/${id}/status`, { status });
export const deletePost = (id) => api.delete(`/posts/${id}`);
