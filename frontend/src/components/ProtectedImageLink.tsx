import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { fetchProtectedFileBlobUrl } from '../api/client';

interface ProtectedImageLinkProps {
  url: string;
  label: string;
  className?: string;
}

export function ProtectedImageLink({
  url,
  label,
  className,
}: ProtectedImageLinkProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
    };
  }, [blobUrl]);

  async function handleOpen() {
    setError(null);
    setLoading(true);
    try {
      const nextBlobUrl = await fetchProtectedFileBlobUrl(url);
      setBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextBlobUrl;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل الصورة.');
    } finally {
      setLoading(false);
    }
  }

  function handleClose() {
    setBlobUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setError(null);
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        disabled={loading}
        className={className}
      >
        {loading ? 'جاري التحميل...' : label}
      </button>

      {(blobUrl || error) && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-4"
          onClick={handleClose}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-800">{label}</span>
              <button
                type="button"
                onClick={handleClose}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error ? (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs p-3 rounded-xl">
                {error}
              </div>
            ) : (
              blobUrl && (
                <img
                  src={blobUrl}
                  alt={label}
                  className="max-h-[75vh] w-full object-contain rounded-xl bg-slate-50"
                />
              )
            )}
          </div>
        </div>
      )}
    </>
  );
}
