# Private worker document storage

Worker uploads are stored outside the frontend's public/static directory. The backend reads and writes them through the worker storage adapter and serves them only through authenticated worker/admin endpoints.

Set `WORKER_STORAGE_DIR` to an absolute directory on private persistent storage. For local development, the default is `storage/worker-documents` under the backend process working directory. The directory is ignored by Git.

Production deployments must mount persistent disk at this directory and include it in a protected backup plan. Files on ephemeral container or serverless storage will be lost when the instance is replaced. Restrict filesystem access to the backend service account; never add this directory to a static file server. Backups contain sensitive identity documents and must receive the same access controls as the live files.

No cloud storage provider or external storage credentials are required.
