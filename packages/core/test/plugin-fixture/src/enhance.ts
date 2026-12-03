import type { SiteEnhance } from "@vaporpress/core/client";

const enhance: SiteEnhance = ({ router }) => {
  router.afterEach((to) => {
    if (typeof document !== "undefined") document.documentElement.dataset["pluginSaw"] = to.path;
  });
};

export default enhance;
