'use client';

import { isAuthError } from '@/lib/api';

import { useState, useEffect, useRef, useMemo } from 'react';
import { Camera, ImageIcon, Loader2, ChevronLeft, ChevronRight, Trash2, Plus, X, Scale } from 'lucide-react';
import { ProgressPhoto, uploadProgressPhoto, getProgressPhotos, deleteProgressPhoto } from '@/lib/features';
import { prepareImageForUpload } from '@/lib/image-utils';
import { haptics } from '@/lib/haptics';
import { toast } from 'sonner';
import { confirm } from '@/components/ConfirmDialog';
import { LoadError, Modal } from '@/components/ui';
import { format, parseISO } from 'date-fns';
import Link from 'next/link';

export default function ProgressPage() {
    const [photos, setPhotos] = useState<ProgressPhoto[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
    const [compareMode, setCompareMode] = useState(false);
    const [compareIndex, setCompareIndex] = useState<number>(0);
    const [showUploadModal, setShowUploadModal] = useState(false);

    // Two inputs, matching FoodCamera: one forces the camera, one opens the gallery
    const cameraInputRef = useRef<HTMLInputElement>(null);
    const galleryInputRef = useRef<HTMLInputElement>(null);
    const [uploadFile, setUploadFile] = useState<File | null>(null);
    const [uploadWeight, setUploadWeight] = useState<string>('');
    const [uploadNotes, setUploadNotes] = useState<string>('');

    const uploadPreviewUrl = useMemo(
        () => (uploadFile ? URL.createObjectURL(uploadFile) : null),
        [uploadFile]
    );
    useEffect(() => {
        return () => {
            if (uploadPreviewUrl) URL.revokeObjectURL(uploadPreviewUrl);
        };
    }, [uploadPreviewUrl]);

    useEffect(() => {
        loadPhotos();
    }, []);

    async function loadPhotos() {
        setLoading(true);
        setLoadError(false);
        try {
            const data = await getProgressPhotos();
            setPhotos(data);
        } catch (error) {
            console.error('Failed to load photos', error);
            if (!isAuthError(error)) setLoadError(true);
        } finally {
            setLoading(false);
        }
    }

    function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (file) setUploadFile(file);
        // Reset so the same file can be re-selected if needed
        e.target.value = '';
    }

    async function handleUpload() {
        if (!uploadFile) return;

        setUploading(true);
        haptics.tap();

        try {
            // Downscale + normalize to JPEG (gallery picks can be huge HEIC originals)
            const prepared = await prepareImageForUpload(uploadFile);
            const newPhoto = await uploadProgressPhoto(prepared, {
                weight: uploadWeight ? parseFloat(uploadWeight) : undefined,
                notes: uploadNotes || undefined,
            });

            setPhotos([newPhoto, ...photos]);
            haptics.success();
            setShowUploadModal(false);
            setUploadFile(null);
            setUploadWeight('');
            setUploadNotes('');
        } catch (error) {
            console.error('Upload failed', error);
            haptics.error();
            toast.error('Failed to upload photo. Please try again.');
        } finally {
            setUploading(false);
        }
    }

    async function handleDelete(id: string) {
        if (!await confirm({ title: 'Delete Photo', message: 'Delete this progress photo?', danger: true })) return;

        haptics.tap();
        try {
            await deleteProgressPhoto(id);
            setPhotos(photos.filter(p => p.id !== id));
            setSelectedIndex(null);
            haptics.success();
        } catch (error) {
            console.error('Delete failed', error);
            haptics.error();
            toast.error('Failed to delete photo. Please try again.');
        }
    }

    const selectedPhoto = selectedIndex !== null ? photos[selectedIndex] : null;
    const comparePhoto = photos[compareIndex];

    // Lightbox keyboard support: Escape closes, arrows navigate
    useEffect(() => {
        if (selectedIndex === null) return;
        function onKeyDown(e: KeyboardEvent) {
            if (e.key === 'Escape') setSelectedIndex(null);
            else if (e.key === 'ArrowLeft') setSelectedIndex(i => (i !== null && i > 0 ? i - 1 : i));
            else if (e.key === 'ArrowRight') setSelectedIndex(i => (i !== null && i < photos.length - 1 ? i + 1 : i));
        }
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [selectedIndex, photos.length]);

    return (
        <main className="min-h-screen bg-[var(--color-bg)] pb-24">
            {/* Header */}
            <header className="sticky top-0 z-40 bg-[var(--color-surface)]/80 backdrop-blur-lg border-b border-[var(--color-border)]">
                <div className="max-w-md mx-auto px-4 py-4 flex items-center justify-between">
                    <Link href="/" className="hit-area p-2 -ml-2 rounded-full hover:bg-[var(--color-surface-elevated)]">
                        <ChevronLeft className="w-5 h-5 text-[var(--color-text)]" />
                    </Link>
                    <h1 className="font-bold text-[var(--color-text)]">Progress Photos</h1>
                    <button
                        onClick={() => setShowUploadModal(true)}
                        className="hit-area p-2 -mr-2 rounded-full bg-[var(--color-primary-strong)] text-white"
                    >
                        <Plus className="w-5 h-5" />
                    </button>
                </div>
            </header>

            <div className="max-w-md mx-auto px-4 py-6">
                {loading ? (
                    <div className="flex justify-center py-20">
                        <Loader2 className="w-8 h-8 animate-spin text-[var(--color-primary)]" />
                    </div>
                ) : loadError ? (
                    <LoadError onRetry={loadPhotos} className="my-10" />
                ) : photos.length === 0 ? (
                    <div className="text-center py-20">
                        <Camera className="w-16 h-16 mx-auto text-[var(--color-text-muted)] mb-4" />
                        <h2 className="text-lg font-bold text-[var(--color-text)] mb-2">No Progress Photos Yet</h2>
                        <p className="text-[var(--color-text-muted)] mb-6">
                            Take your first photo to start tracking your journey
                        </p>
                        <button
                            onClick={() => setShowUploadModal(true)}
                            className="hit-area px-6 py-3 bg-[var(--color-primary-strong)] text-white rounded-xl font-bold"
                        >
                            Add First Photo
                        </button>
                    </div>
                ) : (
                    <>
                        {/* Compare Toggle */}
                        {photos.length >= 2 && (
                            <div className="mb-4 flex items-center justify-between">
                                <span className="text-sm text-[var(--color-text-muted)]">
                                    {photos.length} photos
                                </span>
                                <button
                                    onClick={() => setCompareMode(!compareMode)}
                                    className={`hit-area px-3 py-1 rounded-full text-sm font-medium transition-colors ${compareMode
                                        ? 'bg-[var(--color-primary-strong)] text-white'
                                        : 'bg-[var(--color-surface-elevated)] text-[var(--color-text)]'
                                        }`}
                                >
                                    {compareMode ? 'Exit Compare' : 'Compare'}
                                </button>
                            </div>
                        )}

                        {/* Compare View */}
                        {compareMode && photos.length >= 2 && (
                            <div className="mb-6 p-4 bg-[var(--color-surface-elevated)] rounded-2xl">
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <p className="text-xs text-[var(--color-text-muted)] mb-2">
                                            {format(parseISO(photos[0].created_at), 'MMM d, yyyy')}
                                        </p>
                                        <img
                                            src={photos[0].photo_url}
                                            alt={`Latest progress photo, ${format(parseISO(photos[0].created_at), 'MMM d, yyyy')}`}
                                            className="w-full aspect-[3/4] object-cover rounded-xl"
                                        />
                                        {photos[0].weight_at_capture && (
                                            <p className="text-center mt-2 text-sm font-bold text-[var(--color-text)]">
                                                {photos[0].weight_at_capture} lbs
                                            </p>
                                        )}
                                    </div>
                                    <div>
                                        <p className="text-xs text-[var(--color-text-muted)] mb-2">
                                            {format(parseISO(comparePhoto.created_at), 'MMM d, yyyy')}
                                        </p>
                                        <img
                                            src={comparePhoto.photo_url}
                                            alt={`Comparison progress photo, ${format(parseISO(comparePhoto.created_at), 'MMM d, yyyy')}`}
                                            className="w-full aspect-[3/4] object-cover rounded-xl"
                                        />
                                        {comparePhoto.weight_at_capture && (
                                            <p className="text-center mt-2 text-sm font-bold text-[var(--color-text)]">
                                                {comparePhoto.weight_at_capture} lbs
                                            </p>
                                        )}
                                    </div>
                                </div>

                                {/* Timeline slider */}
                                <div className="mt-4">
                                    <input
                                        type="range"
                                        min={1}
                                        max={photos.length - 1}
                                        value={compareIndex}
                                        onChange={(e) => setCompareIndex(Number(e.target.value))}
                                        className="w-full accent-[var(--color-primary)]"
                                    />
                                </div>
                            </div>
                        )}

                        {/* Photo Grid */}
                        <div className="grid grid-cols-3 gap-2">
                            {photos.map((photo, idx) => (
                                <button
                                    key={photo.id}
                                    onClick={() => {
                                        haptics.tap();
                                        setSelectedIndex(idx);
                                    }}
                                    className="relative aspect-square rounded-xl overflow-hidden group"
                                >
                                    <img
                                        src={photo.photo_url}
                                        alt={`Progress photo from ${format(parseISO(photo.created_at), 'MMM d, yyyy')}`}
                                        loading="lazy"
                                        className="w-full h-full object-cover transition-transform group-hover:scale-105"
                                    />
                                    {photo.weight_at_capture && (
                                        <div className="absolute bottom-1 left-1 bg-black/60 text-white text-xs px-1.5 py-0.5 rounded">
                                            {photo.weight_at_capture}
                                        </div>
                                    )}
                                </button>
                            ))}
                        </div>
                    </>
                )}
            </div>

            {/* Photo Detail Modal */}
            {selectedPhoto && (
                <div role="dialog" aria-modal="true" aria-label="Progress photo" className="fixed inset-0 bg-black/90 flex flex-col" style={{ zIndex: 'var(--z-modal)' }}>
                    <div className="flex justify-between items-center p-4">
                        <button
                            onClick={() => setSelectedIndex(null)}
                            aria-label="Close photo"
                            className="p-2 text-white tap-target focus-ring"
                        >
                            <X className="w-6 h-6" aria-hidden="true" />
                        </button>
                        <span className="text-white text-sm">
                            {format(parseISO(selectedPhoto.created_at), 'MMM d, yyyy')}
                        </span>
                        <button
                            onClick={() => handleDelete(selectedPhoto.id)}
                            aria-label="Delete photo"
                            className="p-2 tap-target focus-ring"
                            style={{ color: 'var(--color-danger)' }}
                        >
                            <Trash2 className="w-5 h-5" aria-hidden="true" />
                        </button>
                    </div>

                    <div className="flex-1 flex items-center justify-center p-4">
                        <img
                            src={selectedPhoto.photo_url}
                            alt={`Progress photo from ${format(parseISO(selectedPhoto.created_at), 'MMM d, yyyy')}`}
                            className="max-h-full max-w-full object-contain rounded-xl"
                        />
                    </div>

                    {(selectedPhoto.weight_at_capture || selectedPhoto.notes) && (
                        <div className="p-4 bg-black/50">
                            {selectedPhoto.weight_at_capture && (
                                <div className="flex items-center gap-2 text-white mb-2">
                                    <Scale className="w-4 h-4" />
                                    <span>{selectedPhoto.weight_at_capture} lbs</span>
                                </div>
                            )}
                            {selectedPhoto.notes && (
                                <p className="text-white/70 text-sm">{selectedPhoto.notes}</p>
                            )}
                        </div>
                    )}

                    {/* Navigation */}
                    {photos.length > 1 && selectedIndex !== null && (
                        <>
                            {selectedIndex > 0 && (
                                <button
                                    onClick={() => setSelectedIndex(selectedIndex - 1)}
                                    aria-label="Previous photo"
                                    className="absolute left-2 top-1/2 -translate-y-1/2 p-2 bg-white/10 rounded-full tap-target focus-ring"
                                >
                                    <ChevronLeft className="w-6 h-6 text-white" aria-hidden="true" />
                                </button>
                            )}
                            {selectedIndex < photos.length - 1 && (
                                <button
                                    onClick={() => setSelectedIndex(selectedIndex + 1)}
                                    aria-label="Next photo"
                                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 bg-white/10 rounded-full tap-target focus-ring"
                                >
                                    <ChevronRight className="w-6 h-6 text-white" aria-hidden="true" />
                                </button>
                            )}
                        </>
                    )}
                </div>
            )}

            {/* Upload Modal */}
            {showUploadModal && (
                <Modal isOpen onClose={() => setShowUploadModal(false)} title="Add Progress Photo" size="md" sheet={false}>

                        <div className="p-4 space-y-4">
                            {/* Two inputs: one forces the camera, one opens the photo library */}
                            <input
                                ref={cameraInputRef}
                                type="file"
                                accept="image/*"
                                capture="environment"
                                onChange={handleFileSelected}
                                className="hidden"
                            />
                            <input
                                ref={galleryInputRef}
                                type="file"
                                accept="image/*"
                                onChange={handleFileSelected}
                                className="hidden"
                            />

                            {uploadFile && uploadPreviewUrl ? (
                                <button
                                    onClick={() => galleryInputRef.current?.click()}
                                    className="hit-area w-full aspect-video border-2 border-dashed border-[var(--color-border)] rounded-xl flex flex-col items-center justify-center gap-2 hover:border-[var(--color-primary)] transition-colors overflow-hidden"
                                >
                                    <img
                                        src={uploadPreviewUrl}
                                        alt="Preview of the photo to upload"
                                        className="w-full h-full object-cover"
                                    />
                                </button>
                            ) : (
                                <div className="grid grid-cols-2 gap-3">
                                    <button
                                        onClick={() => cameraInputRef.current?.click()}
                                        className="hit-area aspect-square border-2 border-dashed border-[var(--color-border)] rounded-xl flex flex-col items-center justify-center gap-2 hover:border-[var(--color-primary)] transition-colors"
                                    >
                                        <Camera className="w-8 h-8 text-[var(--color-text-muted)]" />
                                        <span className="text-sm text-[var(--color-text-muted)]">Take Photo</span>
                                    </button>
                                    <button
                                        onClick={() => galleryInputRef.current?.click()}
                                        className="hit-area aspect-square border-2 border-dashed border-[var(--color-border)] rounded-xl flex flex-col items-center justify-center gap-2 hover:border-[var(--color-primary)] transition-colors"
                                    >
                                        <ImageIcon className="w-8 h-8 text-[var(--color-text-muted)]" />
                                        <span className="text-sm text-[var(--color-text-muted)]">Choose from Gallery</span>
                                    </button>
                                </div>
                            )}

                            {/* Weight input */}
                            <div>
                                <label className="block text-sm font-medium text-[var(--color-text)] mb-1">
                                    Weight (optional)
                                </label>
                                <div className="relative">
                                    <Scale className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted)]" />
                                    <input
                                        type="number"
                                        inputMode="decimal"
                                        value={uploadWeight}
                                        onChange={(e) => setUploadWeight(e.target.value)}
                                        placeholder="Enter weight"
                                        className="w-full pl-10 pr-12 py-3 border border-[var(--color-border)] rounded-xl bg-[var(--color-bg)] text-[var(--color-text)]"
                                    />
                                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]">lbs</span>
                                </div>
                            </div>

                            {/* Notes */}
                            <div>
                                <label className="block text-sm font-medium text-[var(--color-text)] mb-1">
                                    Notes (optional)
                                </label>
                                <textarea
                                    value={uploadNotes}
                                    onChange={(e) => setUploadNotes(e.target.value)}
                                    placeholder="How are you feeling?"
                                    rows={2}
                                    className="w-full p-3 border border-[var(--color-border)] rounded-xl bg-[var(--color-bg)] text-[var(--color-text)] resize-none"
                                />
                            </div>
                        </div>

                        <div className="p-4 border-t border-[var(--color-border)]">
                            <button
                                onClick={handleUpload}
                                disabled={!uploadFile || uploading}
                                className="hit-area w-full py-3 bg-[var(--color-primary-strong)] text-white rounded-xl font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                            >
                                {uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Save Photo'}
                            </button>
                        </div>
                </Modal>
            )}
        </main>
    );
}
