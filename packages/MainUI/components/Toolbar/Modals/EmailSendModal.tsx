import type React from "react";
import { useId, useRef, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import Modal from "../../Modal";
import Button from "../../../../ComponentLibrary/src/components/Button/Button";
import CloseIcon from "../../../../ComponentLibrary/src/assets/icons/x.svg";
import ChevronDown from "../../../../ComponentLibrary/src/assets/icons/chevron-down.svg";
import { useTranslation } from "@/hooks/useTranslation";

export interface EmailFormData {
  to: string;
  cc: string;
  bcc: string;
  replyTo: string;
  subject: string;
  body: string;
  archive: boolean;
  templateId: string;
}

interface Template {
  id: string;
  name: string;
}

interface RecordAttachment {
  id: string;
  name: string;
}

export interface EmailSendModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSend: (data: EmailFormData, files: File[], recordAttachmentIds: string[]) => Promise<void>;
  onFetchRecordAttachments?: () => Promise<RecordAttachment[]>;
  loading: boolean;
  initialData?: {
    to?: string;
    toName?: string;
    cc?: string;
    bcc?: string;
    bccName?: string;
    replyTo?: string;
    subject?: string;
    body?: string;
    archive?: boolean;
    reportFileName?: string;
    templates?: Template[];
    selectedTemplateId?: string;
  };
}

const BODY_REFERENCES = [
  { token: "@cus_ref@", desc: "The document reference of the customer" },
  { token: "@our_ref@", desc: "The reference of the document" },
  { token: "@cus_nam@", desc: "The name of the customer" },
  { token: "@sal_nam@", desc: "The name of the sales rep." },
  { token: "@bp_nam@", desc: "The Business Partner name" },
  { token: "@doc_date@", desc: "The document date" },
  { token: "@doc_desc@", desc: "The document description" },
  { token: "@doc_nextduedate@", desc: "The next due date (if any)" },
  { token: "@doc_lastduedate@", desc: "The last due date (if any)" },
];

const INPUT_CLASS =
  "w-full px-3 py-2 border border-gray-200 rounded-md text-sm focus:outline-none focus:border-(--color-etendo-main)";

const EmailSendModal: React.FC<EmailSendModalProps> = ({
  isOpen,
  onClose,
  onSend,
  onFetchRecordAttachments,
  loading,
  initialData,
}) => {
  const { t } = useTranslation();
  const titleId = useId();
  const [showMoreFields, setShowMoreFields] = useState(false);
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const [addedRecordAttachmentIds, setAddedRecordAttachmentIds] = useState<string[]>([]);
  // null = not yet fetched, [] = fetched but none, [...] = fetched with items
  const [fetchedAttachments, setFetchedAttachments] = useState<RecordAttachment[] | null>(null);
  const [isFetchingAttachments, setIsFetchingAttachments] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const templates = initialData?.templates ?? [];
  const reportFileName = initialData?.reportFileName ?? "";

  const addedRecordAttachments = (fetchedAttachments ?? []).filter((a) => addedRecordAttachmentIds.includes(a.id));
  // Enabled if: not yet fetched, OR there are fetched attachments not yet added
  const canAddRecordAttachments =
    !isFetchingAttachments &&
    (fetchedAttachments === null || fetchedAttachments.some((a) => !addedRecordAttachmentIds.includes(a.id)));

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<EmailFormData>({
    defaultValues: {
      to: initialData?.to ?? "",
      cc: initialData?.cc ?? "",
      bcc: initialData?.bcc ?? "",
      replyTo: initialData?.replyTo ?? "",
      subject: initialData?.subject ?? "",
      body: initialData?.body ?? "",
      archive: initialData?.archive ?? false,
      templateId: initialData?.selectedTemplateId ?? templates[0]?.id ?? "",
    },
  });

  const onSubmit = (data: EmailFormData) => {
    onSend(data, attachedFiles, addedRecordAttachmentIds);
  };

  // Local file: auto-add when chosen
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (file) {
      setAttachedFiles((prev) => [...prev, file]);
    }
    e.target.value = "";
  };

  const handleRemoveLocalFile = (index: number) => {
    setAttachedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  // Record attachments: fetch on first click, add all not yet added on subsequent clicks
  const handleAddRecordAttachments = async () => {
    if (isFetchingAttachments) return;
    let attachments = fetchedAttachments;
    if (attachments === null) {
      setIsFetchingAttachments(true);
      try {
        attachments = onFetchRecordAttachments ? await onFetchRecordAttachments() : [];
      } catch {
        attachments = [];
      } finally {
        setFetchedAttachments(attachments);
        setIsFetchingAttachments(false);
      }
    }
    const newIds = attachments.filter((a) => !addedRecordAttachmentIds.includes(a.id)).map((a) => a.id);
    if (newIds.length > 0) {
      setAddedRecordAttachmentIds((prev) => [...prev, ...newIds]);
    }
  };

  const handleRemoveRecordAttachment = (id: string) => {
    setAddedRecordAttachmentIds((prev) => prev.filter((x) => x !== id));
  };

  return (
    <Modal open={isOpen} onClose={onClose} ariaLabelledBy={titleId} data-testid="Modal__387282">
      <div className="flex items-center justify-center min-h-screen p-4">
        <div className="bg-white rounded-lg shadow-lg w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-gray-200">
            <h3 id={titleId} className="text-lg font-bold">
              {t("email.title")}
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-full hover:bg-(--color-baseline-10)"
              aria-label={t("common.close")}>
              <CloseIcon className="w-4 h-4" data-testid="CloseIcon__387282" />
            </button>
          </div>

          {/* Form body */}
          <form
            id="email-form"
            onSubmit={handleSubmit(onSubmit)}
            className="flex-1 overflow-y-auto p-4 space-y-3 text-sm">
            {/* To */}
            <div className="h-12 flex items-center">
              <div className="w-[15%] flex items-center gap-2 pr-2">
                <label
                  htmlFor="to"
                  className="overflow-hidden text-ellipsis whitespace-nowrap block text-sm font-medium select-none truncate pr-[2px] text-gray-700">
                  {t("email.to")}
                </label>
                <span className="text-[#DC143C] font-bold min-w-[12px]" aria-required>
                  *
                </span>
              </div>
              <div className="w-[85%] flex items-center gap-2">
                <Controller
                  name="to"
                  control={control}
                  rules={{ required: true }}
                  render={({ field }) => (
                    <input
                      {...field}
                      id="to"
                      type="text"
                      placeholder="email@example.com"
                      className={`w-full px-3 py-2 border rounded-md text-sm focus:outline-none focus:border-(--color-etendo-main) ${errors.to ? "border-red-400" : "border-gray-200"}`}
                    />
                  )}
                  data-testid="Controller__387282"
                />
                {initialData?.toName && <span className="text-gray-600 text-sm shrink-0">{initialData.toName}</span>}
              </div>
            </div>

            {/* BCC */}
            <div className="h-12 flex items-center">
              <div className="w-[15%] flex items-center gap-2 pr-2">
                <label
                  htmlFor="bcc"
                  className="overflow-hidden text-ellipsis whitespace-nowrap block text-sm font-medium select-none truncate pr-[2px] text-gray-700">
                  {t("email.bcc")}
                </label>
              </div>
              <div className="w-[85%] flex items-center gap-2">
                <Controller
                  name="bcc"
                  control={control}
                  render={({ field }) => (
                    <input {...field} id="bcc" type="text" placeholder="email@example.com" className={INPUT_CLASS} />
                  )}
                  data-testid="Controller__387282"
                />
                {initialData?.bccName && <span className="text-gray-600 text-sm shrink-0">{initialData.bccName}</span>}
              </div>
            </div>

            {/* Reply-to */}
            <div className="h-12 flex items-center">
              <div className="w-[15%] flex items-center gap-2 pr-2">
                <label
                  htmlFor="replyTo"
                  className="overflow-hidden text-ellipsis whitespace-nowrap block text-sm font-medium select-none truncate pr-[2px] text-gray-700">
                  {t("email.replyTo")}
                </label>
              </div>
              <div className="w-[85%]">
                <Controller
                  name="replyTo"
                  control={control}
                  render={({ field }) => (
                    <input
                      {...field}
                      id="replyTo"
                      type="text"
                      placeholder="email@example.com"
                      className={INPUT_CLASS}
                    />
                  )}
                  data-testid="Controller__387282"
                />
              </div>
            </div>

            {/* Show More Fields toggle */}
            <div className="h-8 flex items-center">
              <div className="w-[15%] pr-2" />
              <div className="w-[85%]">
                <button
                  type="button"
                  onClick={() => setShowMoreFields((p) => !p)}
                  className="text-(--ui-link) underline text-sm hover:brightness-75">
                  [ {showMoreFields ? t("email.hideFields") : t("email.showMoreFields")} ]
                </button>
              </div>
            </div>

            {/* CC (more fields) */}
            {showMoreFields && (
              <div className="h-12 flex items-center">
                <div className="w-[15%] flex items-center gap-2 pr-2">
                  <label
                    htmlFor="cc"
                    className="overflow-hidden text-ellipsis whitespace-nowrap block text-sm font-medium select-none truncate pr-[2px] text-gray-700">
                    {t("email.cc")}
                  </label>
                </div>
                <div className="w-[85%]">
                  <Controller
                    name="cc"
                    control={control}
                    render={({ field }) => (
                      <input {...field} id="cc" type="text" placeholder="email@example.com" className={INPUT_CLASS} />
                    )}
                    data-testid="Controller__387282"
                  />
                </div>
              </div>
            )}

            {/* Subject */}
            <div className="h-12 flex items-center">
              <div className="w-[15%] flex items-center gap-2 pr-2">
                <label
                  htmlFor="subject"
                  className="overflow-hidden text-ellipsis whitespace-nowrap block text-sm font-medium select-none truncate pr-[2px] text-gray-700">
                  {t("email.subject")}
                </label>
                <span className="text-[#DC143C] font-bold min-w-[12px]" aria-required>
                  *
                </span>
              </div>
              <div className="w-[85%]">
                <Controller
                  name="subject"
                  control={control}
                  rules={{ required: true }}
                  render={({ field }) => (
                    <input
                      {...field}
                      id="subject"
                      type="text"
                      className={`w-full px-3 py-2 border rounded-md text-sm focus:outline-none focus:border-(--color-etendo-main) ${errors.subject ? "border-red-400" : "border-gray-200"}`}
                    />
                  )}
                  data-testid="Controller__387282"
                />
              </div>
            </div>

            {/* Message Body + reference panel */}
            <div className="flex items-start">
              <div className="w-[15%] flex items-start gap-2 pr-2 pt-2">
                <label
                  htmlFor="body"
                  className="overflow-hidden text-ellipsis whitespace-nowrap block text-sm font-medium select-none truncate pr-[2px] text-gray-700">
                  {t("email.body")}
                </label>
              </div>
              <div className="w-[85%] flex gap-3">
                <Controller
                  name="body"
                  control={control}
                  render={({ field }) => (
                    <textarea
                      {...field}
                      id="body"
                      rows={8}
                      className="flex-1 px-3 py-2 border border-gray-200 rounded-md text-sm focus:outline-none focus:border-(--color-etendo-main) resize-none"
                    />
                  )}
                  data-testid="Controller__387282"
                />
                {/* Reference panel */}
                <div className="w-64 shrink-0 text-xs text-gray-600 pt-1 leading-relaxed space-y-1">
                  <p className="font-semibold mb-1">References:</p>
                  {BODY_REFERENCES.map(({ token, desc }) => (
                    <p key={token}>
                      <span className="font-semibold">{token}</span>: {desc}
                    </p>
                  ))}
                </div>
              </div>
            </div>

            {/* Template to use */}
            <div className="h-12 flex items-center">
              <div className="w-[15%] flex items-center gap-2 pr-2">
                <label
                  htmlFor="templateId"
                  className="overflow-hidden text-ellipsis whitespace-nowrap block text-sm font-medium select-none truncate pr-[2px] text-gray-700">
                  {t("email.template")}
                </label>
              </div>
              <div className="w-[85%]">
                <Controller
                  name="templateId"
                  control={control}
                  render={({ field }) => (
                    <div className="relative">
                      <select
                        {...field}
                        id="templateId"
                        disabled={templates.length === 0}
                        className="w-full px-3 py-2 border border-gray-200 rounded-md text-sm focus:outline-none focus:border-(--color-etendo-main) disabled:opacity-50 disabled:cursor-not-allowed appearance-none pr-10 bg-white">
                        {templates.length === 0 ? (
                          <option value="">{t("email.noTemplatesAvailable")}</option>
                        ) : (
                          <>
                            <option value="">{t("email.selectTemplate")}</option>
                            {templates.map((tpl) => (
                              <option key={tpl.id} value={tpl.id}>
                                {tpl.name}
                              </option>
                            ))}
                          </>
                        )}
                      </select>
                      {templates.length > 0 && (
                        <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                          <ChevronDown className="w-4 h-4 text-gray-500" data-testid={"ChevronDown__" + field.name} />
                        </div>
                      )}
                    </div>
                  )}
                  data-testid="Controller__387282"
                />
              </div>
            </div>

            {/* Attached Documents */}
            <div className="flex items-start">
              <div className="w-[15%] flex items-start gap-2 pr-2 pt-2">
                <label className="overflow-hidden text-ellipsis whitespace-nowrap block text-sm font-medium select-none truncate pr-[2px] text-gray-700">
                  {t("email.attachDocument")}
                </label>
              </div>
              <div className="w-[85%] space-y-2">
                {/* Attachments table */}
                <table className="w-full border border-gray-200 text-sm rounded-md overflow-hidden">
                  <thead>
                    <tr className="bg-gray-50">
                      <th className="text-left px-3 py-1 border-b border-gray-200 font-semibold">
                        {t("email.fileName")}
                      </th>
                      <th className="text-center px-3 py-1 border-b border-gray-200 font-semibold w-20">
                        {t("email.archive")}
                      </th>
                      <th className="w-8 border-b border-gray-200" />
                    </tr>
                  </thead>
                  <tbody>
                    {/* Report file row */}
                    {reportFileName && (
                      <tr>
                        <td className="px-3 py-1 border-b border-gray-100">{reportFileName}</td>
                        <td className="text-center px-3 py-1 border-b border-gray-100">
                          <Controller
                            name="archive"
                            control={control}
                            render={({ field: { value, onChange, ...rest } }) => (
                              <input
                                type="checkbox"
                                checked={value}
                                onChange={(e) => onChange(e.target.checked)}
                                {...rest}
                                className="h-4 w-4 cursor-pointer"
                              />
                            )}
                            data-testid="Controller__387282"
                          />
                        </td>
                        <td className="border-b border-gray-100" />
                      </tr>
                    )}
                    {/* Record attachments added by user */}
                    {addedRecordAttachments.map((att) => (
                      <tr key={att.id}>
                        <td className="px-3 py-1 border-b border-gray-100">{att.name}</td>
                        <td className="border-b border-gray-100" />
                        <td className="text-center border-b border-gray-100">
                          <button
                            type="button"
                            onClick={() => handleRemoveRecordAttachment(att.id)}
                            className="p-1 text-gray-400 hover:text-red-500 rounded"
                            aria-label={t("email.removeAttachment")}>
                            <CloseIcon className="w-3 h-3" data-testid="CloseIcon__387282" />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {/* User-uploaded local files */}
                    {attachedFiles.map((file, idx) => (
                      <tr key={`${file.name}-${idx}`}>
                        <td className="px-3 py-1 border-b border-gray-100">{file.name}</td>
                        <td className="border-b border-gray-100" />
                        <td className="text-center border-b border-gray-100">
                          <button
                            type="button"
                            onClick={() => handleRemoveLocalFile(idx)}
                            className="p-1 text-gray-400 hover:text-red-500 rounded"
                            aria-label={t("email.removeAttachment")}>
                            <CloseIcon className="w-3 h-3" data-testid="CloseIcon__387282" />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {!reportFileName && addedRecordAttachments.length === 0 && attachedFiles.length === 0 && (
                      <tr>
                        <td colSpan={3} className="px-3 py-2 text-gray-400 text-center">
                          —
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>

                {/* Hidden file input — auto-adds on selection */}
                <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileChange} />

                {/* Choose File row */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1 text-sm border border-gray-200 rounded-md hover:border-(--color-etendo-main) hover:bg-gray-50 transition-colors">
                    Choose File
                  </button>
                </div>
              </div>
            </div>

            {/* Add Attachment button — attaches the record's Etendo files */}
            <div className="flex items-center gap-3 pt-1">
              <div className="w-[15%] pr-2" />
              <div className="w-[85%]">
                <Button
                  variant="outlined"
                  type="button"
                  onClick={handleAddRecordAttachments}
                  disabled={!canAddRecordAttachments}
                  data-testid="Button__387282">
                  {isFetchingAttachments ? "..." : t("email.addAttachment")}
                </Button>
              </div>
            </div>
            {/* Footer included in form to support submit outside on JSDOM */}
            <div className="flex gap-3 justify-end mx-3 my-3">
              <Button
                variant="outlined"
                size="large"
                className="w-49"
                onClick={onClose}
                disabled={loading}
                data-testid="Button__387282">
                {t("common.cancel")}
              </Button>
              <Button
                variant="filled"
                size="large"
                className="w-49"
                type="submit"
                disabled={loading}
                data-testid="Button__387282">
                {loading ? t("email.sending") : t("email.send")}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </Modal>
  );
};

export default EmailSendModal;
