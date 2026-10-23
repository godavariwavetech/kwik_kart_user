// Static build: every mock image is a full URL or a bundled require(), so nothing needs
// resolving against an API host. Kept so the screens' resolveImage() calls stay unchanged.
export const resolveImage = (url) => url;
