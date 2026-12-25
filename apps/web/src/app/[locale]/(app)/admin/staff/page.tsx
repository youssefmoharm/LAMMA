import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { getStaff, requireStaff } from "@/features/admin/data";
import { GrantForm, RevokeButton } from "@/features/admin/forms";
import { Table } from "@/features/admin/table";

export default async function AdminStaffPage() {
  await requireStaff("admin");
  const [t, staff] = await Promise.all([getTranslations("admin"), getStaff()]);
  return (
    <div className="page">
      <PageHeader title={t("staff")} />
      <GrantForm />
      <div className="mt-12">
        <Table label={t("staff")} head={[t("email"), t("role"), t("actions")]}>
          {staff.map((person) => (
            <tr key={`${person.user_id}-${person.role}`}>
              <td className="font-semibold"><bdi>{person.email}</bdi></td>
              <td>{t(person.role)}</td>
              <td><RevokeButton email={person.email} role={person.role} /></td>
            </tr>
          ))}
        </Table>
      </div>
    </div>
  );
}
