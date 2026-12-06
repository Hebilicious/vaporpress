import type { PageImage } from "@vaporpress/core/vite";

const cardImage: PageImage = (page) => (page.path.startsWith("/section") ? { src: "/og/section.jpg", alt: "The card of the section." } : undefined);

export default cardImage;
