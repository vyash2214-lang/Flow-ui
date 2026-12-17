
"use client";

import {
  Button as AriaButton,
  Dialog,
  Heading,
  Modal,
  ModalOverlay,
} from "react-aria-components";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isLoading?: boolean;
  error?: string;
  onConfirm: () => void | Promise<void>;
  onOpenChange: (open: boolean) => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  isLoading = false,
  error,
  onConfirm,
  onOpenChange,
}: ConfirmDialogProps) {
  return (
    <ModalOverlay
      isOpen={open}
      onOpenChange={(nextOpen) => {
        if (!isLoading) onOpenChange(nextOpen);
      }}
      isDismissable={!isLoading}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#030812]/75 p-4 backdrop-blur-sm data-[entering]:animate-in data-[entering]:fade-in-0 data-[entering]:duration-200 data-[exiting]:animate-out data-[exiting]:fade-out-0 data-[exiting]:duration-150"
    >
      <Modal className="w-full max-w-[420px] outline-none data-[entering]:animate-in data-[entering]:fade-in-0 data-[entering]:zoom-in-95 data-[entering]:duration-200 data-[exiting]:animate-out data-[exiting]:fade-out-0 data-[exiting]:zoom-out-95 data-[exiting]:duration-150">
        <Dialog
          aria-label={title}
          className="overflow-hidden rounded-2xl border border-[#26364C] bg-[#0B1526] shadow-2xl shadow-black/50 outline-none"
        >
          {({ close }) => (
            <>
              <div className="flex items-start gap-4 border-b border-[#1D2B40] p-5 sm:p-6">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-500/20 bg-red-500/10 text-red-400">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    className="h-5 w-5"
                    aria-hidden="true"
                  >
                    <path
                      d="M12 9v4m0 4h.01M10.3 3.9 2.7 17.1A2 2 0 0 0 4.4 20h15.2a2 2 0 0 0 1.7-2.9L13.7 3.9a2 2 0 0 0-3.4 0Z"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>

                <div className="min-w-0 flex-1">
                  <Heading
                    slot="title"
                    className="text-base font-semibold text-white"
                  >
                    {title}
                  </Heading>

                  <p className="mt-1.5 text-sm leading-relaxed text-[#9BAAC0]">
                    {description}
                  </p>
                </div>
              </div>

              <div className="p-5 sm:p-6">
                {error && (
                  <div
                    role="alert"
                    className="mb-4 rounded-xl border border-red-500/20 bg-red-500/10 px-3.5 py-3 text-xs leading-relaxed text-red-300"
                  >
                    {error}
                  </div>
                )}

                <div className="flex flex-col-reverse gap-2.5 min-[360px]:flex-row min-[360px]:justify-end">
                  <AriaButton
                    onPress={() => {
                      if (!isLoading) {
                        close();
                        onOpenChange(false);
                      }
                    }}
                    isDisabled={isLoading}
                    className="h-10 rounded-xl border border-[#26364C] px-4 text-sm font-medium text-[#AAB8CC] transition-colors hover:bg-[#111C2D] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2879E5] disabled:opacity-50"
                  >
                    {cancelLabel}
                  </AriaButton>

                  <AriaButton
                    onPress={onConfirm}
                    isDisabled={isLoading}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#D94F5D] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#EC5968] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isLoading && (
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    )}
                    {isLoading ? "Please wait..." : confirmLabel}
                  </AriaButton>
                </div>
              </div>
            </>
          )}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
