/// <reference types="vite/client" />
/// <reference types="vaporpress/image" />
declare module "*.vue" {
  import type { VaporComponent } from "vue";
  const component: VaporComponent;
  export default component;
}
