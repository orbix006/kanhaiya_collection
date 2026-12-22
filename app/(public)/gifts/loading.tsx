export default function GiftsLoading() {
  return (
    <main className="relative z-10 min-h-screen py-10 sm:py-14 bg-transparent">
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10 animate-pulse">
        <div className="h-48 rounded-2xl bg-[#2C1810]/8" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-36 rounded-2xl bg-[#2C1810]/8" />
          ))}
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div key={i} className="aspect-[3/4] rounded-2xl bg-[#2C1810]/8" />
          ))}
        </div>
      </div>
    </main>
  );
}
