"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type FileRowMenuProps = {
  onRename: () => void;
  onDownload?: () => void;
  onDelete: () => void;
  sharingEnabled?: boolean;
  onEnableSharing?: () => void;
  onDisableSharing?: () => void;
  onCopyShareLink?: () => void;
  onRegenerateShareLink?: () => void;
  disabled?: boolean;
};

type MenuPosition = {
  top: number;
  left: number;
  openUp: boolean;
};

export function FileRowMenu({
  onRename,
  onDownload,
  onDelete,
  sharingEnabled,
  onEnableSharing,
  onDisableSharing,
  onCopyShareLink,
  onRegenerateShareLink,
  disabled,
}: FileRowMenuProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const hasSharing = Boolean(
    onEnableSharing ||
      onDisableSharing ||
      onCopyShareLink ||
      onRegenerateShareLink,
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return;

    function updatePosition() {
      const button = buttonRef.current;
      if (!button) return;
      const rect = button.getBoundingClientRect();
      const menuWidth = 200;
      let itemCount = 2; // rename + delete
      if (onDownload) itemCount += 1;
      if (hasSharing) {
        itemCount += sharingEnabled ? 3 : 1;
      }
      const menuHeight = itemCount * 40 + 8;
      const gap = 6;
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUp = spaceBelow < menuHeight + gap && rect.top > menuHeight;
      const left = Math.min(
        Math.max(8, rect.right - menuWidth),
        window.innerWidth - menuWidth - 8,
      );
      const top = openUp
        ? Math.max(8, rect.top - menuHeight - gap)
        : Math.min(rect.bottom + gap, window.innerHeight - menuHeight - 8);

      setPosition({ top, left, openUp });
    }

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, onDownload, hasSharing, sharingEnabled]);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (
        buttonRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    }

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const menu = open && mounted && position ? (
    <div
      ref={menuRef}
      role="menu"
      className="fixed z-[100] min-w-[200px] rounded-xl border border-[var(--line)] bg-white py-1 shadow-[0_12px_40px_rgba(26,26,46,0.16)]"
      style={{ top: position.top, left: position.left }}
    >
      <button
        type="button"
        role="menuitem"
        className="block w-full px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-muted)]"
        onClick={() => {
          setOpen(false);
          onRename();
        }}
      >
        Rename
      </button>
      {onDownload ? (
        <button
          type="button"
          role="menuitem"
          className="block w-full px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-muted)]"
          onClick={() => {
            setOpen(false);
            onDownload();
          }}
        >
          Download
        </button>
      ) : null}
      {hasSharing ? (
        <>
          {sharingEnabled ? (
            <>
              {onCopyShareLink ? (
                <button
                  type="button"
                  role="menuitem"
                  className="block w-full px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-muted)]"
                  onClick={() => {
                    setOpen(false);
                    onCopyShareLink();
                  }}
                >
                  Copy sharing link
                </button>
              ) : null}
              {onRegenerateShareLink ? (
                <button
                  type="button"
                  role="menuitem"
                  className="block w-full px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-muted)]"
                  onClick={() => {
                    setOpen(false);
                    onRegenerateShareLink();
                  }}
                >
                  Regenerate sharing link
                </button>
              ) : null}
              {onDisableSharing ? (
                <button
                  type="button"
                  role="menuitem"
                  className="block w-full px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-muted)]"
                  onClick={() => {
                    setOpen(false);
                    onDisableSharing();
                  }}
                >
                  Disable sharing
                </button>
              ) : null}
            </>
          ) : onEnableSharing ? (
            <button
              type="button"
              role="menuitem"
              className="block w-full px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-muted)]"
              onClick={() => {
                setOpen(false);
                onEnableSharing();
              }}
            >
              Enable sharing
            </button>
          ) : null}
        </>
      ) : null}
      <button
        type="button"
        role="menuitem"
        className="block w-full px-3 py-2.5 text-left text-sm text-[var(--danger)] hover:bg-[var(--danger-soft)]"
        onClick={() => {
          setOpen(false);
          onDelete();
        }}
      >
        Delete
      </button>
    </div>
  ) : null;

  return (
    <div className="relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-label="More actions"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] disabled:opacity-50"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
          <circle cx="12" cy="5" r="1.6" />
          <circle cx="12" cy="12" r="1.6" />
          <circle cx="12" cy="19" r="1.6" />
        </svg>
      </button>
      {mounted ? createPortal(menu, document.body) : null}
    </div>
  );
}
