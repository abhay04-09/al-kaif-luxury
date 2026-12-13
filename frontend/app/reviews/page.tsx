import type { Metadata } from "next";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { ReviewsBoard, type PublicReview } from "@/components/reviews/reviews-board";
import { apiGet } from "@/lib/api";
import { SITE_NAME } from "@/lib/site";

// The approved reviews are the same for everyone, so the page is cached and
// rebuilt at most once a minute; a newly approved review appears within it.
// What only the signed-in customer sees (their own waiting reviews) is fetched
// in the browser.
export const revalidate = 60;

export const metadata: Metadata = {
  title: `Customer Reviews | ${SITE_NAME}`,
  description: `What customers say about ${SITE_NAME} jewellery: real reviews and photos from people who bought from us.`,
  alternates: { canonical: "/reviews" }
};

type ReviewsResponse = {
  count: number;
  average: number | null;
  reviews: PublicReview[];
  photosEnabled: boolean;
};

export default async function ReviewsPage() {
  const data = await apiGet<ReviewsResponse>("/api/store-reviews", 60);

  return (
    <>
      <Navbar />
      <main className="mx-auto min-h-screen max-w-5xl px-4 pb-20 pt-10 sm:px-8">
        <ReviewsBoard
          average={data?.average ?? null}
          count={data?.count ?? 0}
          initial={data?.reviews ?? []}
          photosEnabled={data?.photosEnabled ?? false}
        />
      </main>
      <Footer />
    </>
  );
}
