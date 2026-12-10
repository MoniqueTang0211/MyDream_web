/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 塔罗牌面图 CDN 前缀；留空时回退到 features.cloudFileBase，再回退到随包 public/tarot */
  readonly VITE_TAROT_IMAGE_BASE?: string;
  /** CloudBase 环境 ID；留空时回退到 features.cloudEnv */
  readonly VITE_CLOUDBASE_ENV_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
