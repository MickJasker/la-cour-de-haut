import { describe, it, expect, vi, beforeEach } from "vitest";

const { delMock } = vi.hoisted(() => ({ delMock: vi.fn() }));
vi.mock("@vercel/blob", () => ({ del: delMock }));

import {
  isVercelBlobUrl,
  deleteBlob,
  deleteBlobAndRecord,
  replaceBlob,
} from "./blob-delete";

const BLOB_URL = "https://abc123.public.blob.vercel-storage.com/foo.jpg";
const NON_BLOB_URL = "https://picsum.photos/seed/foo/800/600";

beforeEach(() => {
  delMock.mockReset();
  delMock.mockResolvedValue(undefined);
  vi.spyOn(console, "error")
    .mockClear()
    .mockImplementation(() => {});
});

describe("isVercelBlobUrl", () => {
  it("recognizes a Vercel Blob URL by hostname", () => {
    expect(isVercelBlobUrl(BLOB_URL)).toBe(true);
  });

  it("skips non-Blob hosts, e.g. the E2E picsum stub", () => {
    expect(isVercelBlobUrl(NON_BLOB_URL)).toBe(false);
  });

  it("is not fooled by a hostname merely containing the string elsewhere", () => {
    expect(
      isVercelBlobUrl("https://evil.example.com/?x=blob.vercel-storage.com"),
    ).toBe(false);
  });

  it("treats malformed URLs as non-Blob", () => {
    expect(isVercelBlobUrl("not a url")).toBe(false);
  });
});

describe("deleteBlob", () => {
  it("skips non-Blob URLs without calling del()", async () => {
    await deleteBlob(NON_BLOB_URL);
    expect(delMock).not.toHaveBeenCalled();
  });

  it("calls del() for Blob URLs and propagates failures", async () => {
    delMock.mockRejectedValueOnce(new Error("blob storage down"));
    await expect(deleteBlob(BLOB_URL)).rejects.toThrow("blob storage down");
    expect(delMock).toHaveBeenCalledWith(BLOB_URL);
  });
});

describe("replaceBlob", () => {
  const NEW_URL = "https://abc123.public.blob.vercel-storage.com/new.jpg";

  it("deletes the old file only after the new URL is saved", async () => {
    const steps: string[] = [];
    delMock.mockImplementationOnce(async (url: string) => {
      steps.push(`delete ${url}`);
    });

    await replaceBlob({ oldUrl: BLOB_URL, newUrl: NEW_URL }, async () => {
      await Promise.resolve();
      steps.push("saved");
    });

    expect(steps).toEqual(["saved", `delete ${BLOB_URL}`]);
  });

  it("keeps the old file and propagates the error when saving fails", async () => {
    await expect(
      replaceBlob({ oldUrl: BLOB_URL, newUrl: NEW_URL }, async () => {
        throw new Error("connection reset");
      }),
    ).rejects.toThrow("connection reset");
    expect(delMock).not.toHaveBeenCalled();
  });

  it("logs a failed delete of the old file without failing the save", async () => {
    const deleteError = new Error("blob storage down");
    delMock.mockRejectedValueOnce(deleteError);
    const save = vi.fn().mockResolvedValueOnce(undefined);

    await expect(
      replaceBlob({ oldUrl: BLOB_URL, newUrl: NEW_URL }, save),
    ).resolves.toBeUndefined();
    expect(save).toHaveBeenCalledTimes(1);
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining(BLOB_URL),
      deleteError,
    );
  });

  it("saves but does not delete the file when the URL is unchanged", async () => {
    const save = vi.fn().mockResolvedValueOnce(undefined);
    await replaceBlob({ oldUrl: BLOB_URL, newUrl: BLOB_URL }, save);
    expect(save).toHaveBeenCalledTimes(1);
    expect(delMock).not.toHaveBeenCalled();
  });

  it("leaves an old file not hosted on Vercel Blob alone", async () => {
    const save = vi.fn().mockResolvedValueOnce(undefined);
    await replaceBlob({ oldUrl: NON_BLOB_URL, newUrl: NEW_URL }, save);
    expect(save).toHaveBeenCalledTimes(1);
    expect(delMock).not.toHaveBeenCalled();
  });

  it("only saves when there is no old file", async () => {
    const save = vi.fn().mockResolvedValueOnce(undefined);
    await replaceBlob({ oldUrl: null, newUrl: NEW_URL }, save);
    expect(save).toHaveBeenCalledTimes(1);
    expect(delMock).not.toHaveBeenCalled();
  });
});

describe("deleteBlobAndRecord", () => {
  it("deletes the blob then the record on the happy path", async () => {
    delMock.mockResolvedValueOnce(undefined);
    const deleteRecord = vi.fn().mockResolvedValueOnce(undefined);

    await deleteBlobAndRecord(BLOB_URL, deleteRecord, {
      entityLabel: "Gallery image",
      id: "img-1",
    });

    expect(delMock).toHaveBeenCalledWith(BLOB_URL);
    expect(deleteRecord).toHaveBeenCalledTimes(1);
  });

  it("skips the blob delete for a non-Blob URL but still deletes the record", async () => {
    const deleteRecord = vi.fn().mockResolvedValueOnce(undefined);

    await deleteBlobAndRecord(NON_BLOB_URL, deleteRecord, {
      entityLabel: "Gallery image",
      id: "img-1",
    });

    expect(delMock).not.toHaveBeenCalled();
    expect(deleteRecord).toHaveBeenCalledTimes(1);
  });

  it("propagates a blob delete failure without touching the record", async () => {
    delMock.mockRejectedValueOnce(new Error("blob storage down"));
    const deleteRecord = vi.fn();

    await expect(
      deleteBlobAndRecord(BLOB_URL, deleteRecord, {
        entityLabel: "Gallery image",
        id: "img-1",
      }),
    ).rejects.toThrow("blob storage down");
    expect(deleteRecord).not.toHaveBeenCalled();
  });

  it("wraps a DB failure after a successful blob delete in a descriptive error", async () => {
    delMock.mockResolvedValueOnce(undefined);
    const dbError = new Error("connection reset");
    const deleteRecord = vi.fn().mockRejectedValueOnce(dbError);

    let caught: unknown;
    try {
      await deleteBlobAndRecord(BLOB_URL, deleteRecord, {
        entityLabel: "Gallery image",
        id: "img-1",
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(Error);
    expect((caught as Error).message).toBe(
      "Gallery image blob was deleted from storage but the database record (id=img-1) could not be removed. Please delete the DB row manually.",
    );
    expect((caught as Error).cause).toBe(dbError);
  });
});
