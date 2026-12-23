declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    INITIAL_SETUP_KEY?: string;
    BACKUP_MIRROR_URL?: string;
    BACKUP_MIRROR_TOKEN?: string;
    BACKUP_SERVICE_TOKEN?: string;
    CLASSROOM_ENCRYPTION_KEY?: string;
  }
}
