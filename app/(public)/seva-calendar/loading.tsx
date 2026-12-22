export default function SevaCalendarLoading() {
  return (
    <main className="relative z-10 min-h-screen bg-transparent">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-20 space-y-10 animate-pulse">
        <div className="flex flex-col items-center space-y-3">
          <div className="h-3 w-36 rounded bg-[#2C1810]/10" />
          <div className="h-10 w-52 rounded bg-[#2C1810]/10" />
          <div className="h-4 w-72 rounded bg-[#2C1810]/8" />
        </div>
        <div className="border-t border-[#2C1810]/12 pt-6 space-y-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-start justify-between gap-4 py-4 border-b border-[#2C1810]/10">
              <div className="flex items-start gap-5">
                <div className="h-12 w-12 rounded bg-[#2C1810]/8" />
                <div className="space-y-2">
                  <div className="h-3 w-20 rounded bg-[#2C1810]/8" />
                  <div className="h-5 w-48 rounded bg-[#2C1810]/10" />
                  <div className="h-3 w-64 rounded bg-[#2C1810]/8" />
                </div>
              </div>
              <div className="h-4 w-28 rounded bg-[#2C1810]/8" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
