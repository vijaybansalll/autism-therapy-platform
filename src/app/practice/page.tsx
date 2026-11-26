import { redirect } from "next/navigation";

export default async function PracticeRedirectPage(props: {
  searchParams: Promise<{ video?: string }>;
}) {
  const searchParams = await props.searchParams;
  const query = searchParams.video
    ? `/?tab=practice&video=${encodeURIComponent(searchParams.video)}`
    : "/?tab=practice";
  redirect(query);
}
