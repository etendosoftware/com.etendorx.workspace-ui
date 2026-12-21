import ServerMessage from "@/components/ServerMessage";

const MESSAGE_CLASS = "text-sm md:text-base font-medium break-words";

export const ToastContent = ({
  message,
  isHtml,
  onOpenRecord,
  onReload,
  reloadLabel,
}: {
  message: string;
  isHtml?: boolean;
  /** Runs before a link of the message opens its record. */
  onOpenRecord?: () => void;
  onReload?: () => void | Promise<void>;
  reloadLabel?: string;
}) => {
  if (!message) return null;

  // Auto-detect HTML if not explicitly provided
  const hasHtmlTags = isHtml || /<[a-z][\s\S]*>/i.test(message);

  const renderMessage = () => {
    if (hasHtmlTags) {
      return (
        <ServerMessage
          text={message}
          className={`${MESSAGE_CLASS} whitespace-pre-line`}
          onOpenRecord={onOpenRecord}
          data-testid="ServerMessage__4d7de7"
        />
      );
    }

    return <div className={`${MESSAGE_CLASS} whitespace-pre-wrap`}>{message}</div>;
  };

  return (
    <div className="flex flex-col gap-2">
      {renderMessage()}
      {onReload && (
        <button
          type="button"
          onClick={() => onReload()}
          className="text-sm font-bold underline hover:opacity-80 transition-opacity self-start">
          {reloadLabel || "Reload"}
        </button>
      )}
    </div>
  );
};
