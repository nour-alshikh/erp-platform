'use client';

import type { PermissionModule, RoleAction } from '@/lib/api/settings';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const ACTIONS: { key: RoleAction; label: string }[] = [
  { key: 'view', label: 'View' },
  { key: 'create', label: 'Create' },
  { key: 'edit', label: 'Edit' },
  { key: 'delete', label: 'Delete' },
];

const namesOf = (module: PermissionModule) => [...Object.values(module.actions), ...module.extra.map((e) => e.name)];

/** Modules × view / create / edit / delete, plus the special permissions of each module. */
export function PermissionTable({
  modules,
  value,
  onChange,
}: {
  modules: PermissionModule[];
  value: string[];
  onChange: (value: string[]) => void;
}) {
  function toggle(module: PermissionModule, name: string) {
    const { view } = module.actions;
    if (!value.includes(name)) {
      // Nothing in a module works without opening it.
      onChange(Array.from(new Set([...value, name, ...(view ? [view] : [])])));
    } else if (name === view) {
      const names = namesOf(module);
      onChange(value.filter((v) => !names.includes(v)));
    } else {
      onChange(value.filter((v) => v !== name));
    }
  }

  const box = (module: PermissionModule, name: string, label: string) => (
    <input type="checkbox" aria-label={`${module.label}: ${label}`} checked={value.includes(name)} onChange={() => toggle(module, name)} />
  );

  return (
    <div className="border rounded-lg overflow-hidden bg-background">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Module</TableHead>
            {ACTIONS.map((a) => <TableHead key={a.key} className="text-center w-20">{a.label}</TableHead>)}
            <TableHead>Also allow</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {modules.map((module) => (
            <TableRow key={module.label}>
              <TableCell className="font-medium">{module.label}</TableCell>
              {ACTIONS.map(({ key, label }) => (
                <TableCell key={key} className="text-center">
                  {module.actions[key] ? box(module, module.actions[key]!, label) : <span className="text-muted-foreground">—</span>}
                </TableCell>
              ))}
              <TableCell className="whitespace-normal">
                {module.extra.map((extra) => (
                  <label key={extra.name} className="flex items-center gap-2 text-sm py-0.5">
                    {box(module, extra.name, extra.label)}
                    {extra.label}
                  </label>
                ))}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
