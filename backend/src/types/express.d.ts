declare namespace Express {
  namespace Multer {
    interface File {
      fieldname: string;
      originalname: string;
      encoding: string;
      mimetype: string;
      size: number;
      buffer: Buffer;
    }
  }

  export interface Request {
    user?: {
      userId: string;
      role: string;
    };
    file?: Multer.File;
  }
}

declare module "multer" {
  import { RequestHandler } from "express";

  interface Options {
    storage?: unknown;
    limits?: { files?: number; fileSize?: number };
  }

  function multer(options?: Options): {
    single(fieldName: string): RequestHandler;
  };

  namespace multer {
    function memoryStorage(): unknown;
    class MulterError extends Error {
      code: string;
    }
  }

  export = multer;
}
