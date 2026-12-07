/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 塔罗牌面图 CDN 前缀；留空时回退到 features.cloudFileBase */
  readonly VITE_TAROT_IMAGE_BASE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
