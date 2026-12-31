import { useState, type FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { Button, ConfirmDialog, Field, Input, Sheet } from '~/components/ui';
import {
  useDeleteOfficers,
  useSaveOfficers,
} from '~/hooks/queries/useOfficerQueries';
import {
  canDeleteOfficers,
  isOfficersManager,
} from '~/components/Layout/constants';
import useAuth from '~/hooks/useAuth';
import type { OfficerGeneration } from '~/services/types';
import { parseNames } from './officerUtils';

type Row = { key: number; role: string; names: string };

let rowKey = 0;
const toRow = (role: string, names: string[] = []): Row => ({
  key: ++rowKey,
  role,
  names: names.join(', '),
});

type OfficerEditorProps = {
  /** The 기수 to change; closed when left out. */
  generation?: OfficerGeneration;
  onClose: () => void;
  onDone: (message: string) => void;
};

/** 기수 수정 form, a sheet on mobile and a dialog on desktop. */
export default function OfficerEditor({
  generation,
  ...props
}: OfficerEditorProps) {
  // Remount on every open so the form starts from the given 기수.
  return generation ? <EditorForm generation={generation} {...props} /> : null;
}

function EditorForm({
  generation,
  onClose,
  onDone,
}: OfficerEditorProps & { generation: OfficerGeneration }) {
  const { grade } = useAuth().authInfo.user;
  const [president, setPresident] = useState(generation.president);
  const [rows, setRows] = useState<Row[]>(() =>
    generation.roles.map((role) => toRow(role.role, role.names)),
  );
  const [submitted, setSubmitted] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const save = useSaveOfficers();
  const remove = useDeleteOfficers();

  // A row left fully empty is dropped; a half-filled one is an error.
  const filled = rows.filter((row) => row.role.trim() || row.names.trim());
  const rowError = (row: Row) =>
    !row.role.trim() && !row.names.trim()
      ? undefined
      : !row.role.trim()
        ? '직책을 적어 주세요.'
        : parseNames(row.names).length === 0
          ? '이름을 적어 주세요.'
          : undefined;
  const presidentError = president.trim()
    ? undefined
    : '회장 이름을 적어 주세요.';
  const invalid = Boolean(presidentError) || filled.some(rowError);

  const updateRow = (key: number, change: Partial<Row>) =>
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...change } : row)),
    );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (invalid) return;
    save.mutate(
      {
        generation: generation.generation,
        president: president.trim(),
        roles: filled.map((row) => ({
          role: row.role.trim(),
          names: parseNames(row.names),
        })),
      },
      {
        onSuccess: () => {
          onClose();
          onDone('임원진을 저장했어요');
        },
      },
    );
  };

  const deleteGeneration = () => {
    remove.mutate(generation.generation, {
      onSuccess: () => {
        setConfirmDelete(false);
        onClose();
        onDone(`${generation.generation}대를 삭제했어요`);
      },
    });
  };

  const failed = save.isError || remove.isError;

  return (
    <>
      <Sheet
        open
        onOpenChange={(open) => !open && onClose()}
        title={`${generation.generation}대 수정`}
        description="이름이 여럿이면 쉼표로 나눠 주세요."
        footer={
          <div className="flex w-full items-center gap-2">
            {canDeleteOfficers(grade) && (
              <Button
                variant="ghost"
                className="mr-auto text-danger"
                onClick={() => setConfirmDelete(true)}
              >
                삭제
              </Button>
            )}
            <Button
              variant="secondary"
              className={canDeleteOfficers(grade) ? undefined : 'ml-auto'}
              onClick={onClose}
            >
              취소
            </Button>
            <Button
              type="submit"
              form="officer-editor"
              loading={save.isPending}
            >
              저장
            </Button>
          </div>
        }
      >
        <form
          id="officer-editor"
          onSubmit={submit}
          noValidate
          className="flex flex-col gap-5 px-2 pb-2"
        >
          {/* 회장 is required, and its column is separate from the roles. */}
          <Field
            label="회장"
            required
            error={submitted ? presidentError : undefined}
          >
            <Input
              value={president}
              onChange={(event) => setPresident(event.target.value)}
              placeholder="이름"
              // The 회장 is who the 기수 is matched by: 운영진 rename them.
              disabled={!isOfficersManager(grade)}
            />
          </Field>
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1.5 text-label text-fg">다른 임원</legend>
            {rows.map((row, index) => {
              const error = submitted ? rowError(row) : undefined;
              return (
                <div key={row.key} className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <Input
                      aria-label={`${index + 1}번째 직책`}
                      placeholder="직책"
                      value={row.role}
                      onChange={(event) =>
                        updateRow(row.key, { role: event.target.value })
                      }
                      aria-invalid={Boolean(error) || undefined}
                      className="w-28 shrink-0"
                    />
                    <Input
                      aria-label={`${row.role || `${index + 1}번째 직책`} 이름`}
                      placeholder="이름"
                      value={row.names}
                      onChange={(event) =>
                        updateRow(row.key, { names: event.target.value })
                      }
                      aria-invalid={Boolean(error) || undefined}
                      className="min-w-0 flex-1"
                    />
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`${row.role || `${index + 1}번째`} 줄 지우기`}
                      onClick={() =>
                        setRows((current) =>
                          current.filter((r) => r.key !== row.key),
                        )
                      }
                    >
                      <X />
                    </Button>
                  </div>
                  {error && <p className="text-caption text-danger">{error}</p>}
                </div>
              );
            })}
            <Button
              variant="secondary"
              size="sm"
              className="self-start"
              onClick={() => setRows((current) => [...current, toRow('')])}
            >
              <Plus aria-hidden />
              직책 추가
            </Button>
          </fieldset>
          {failed && (
            <p className="text-caption text-danger" role="alert">
              저장하지 못했어요. 잠시 후 다시 시도해 주세요.
            </p>
          )}
        </form>
      </Sheet>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`${generation.generation}대를 삭제할까요?`}
        description="이 기수의 임원 기록이 모두 지워져요."
        confirmLabel="삭제"
        tone="danger"
        loading={remove.isPending}
        onConfirm={deleteGeneration}
      />
    </>
  );
}
