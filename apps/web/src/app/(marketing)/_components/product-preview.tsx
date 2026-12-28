const SPENDING = [
  { label: "Housing", amount: "$1,420", width: "78%", color: "bg-primary" },
  { label: "Food", amount: "$486", width: "48%", color: "bg-accent" },
  { label: "Transport", amount: "$264", width: "31%", color: "bg-warning" },
] as const;

function WindowFrame({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="img"
      aria-label={label}
      className="overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl shadow-primary/10"
    >
      <div
        aria-hidden="true"
        className="flex h-9 items-center gap-1.5 border-b border-border px-4"
      >
        <span className="h-2.5 w-2.5 rounded-full bg-negative" />
        <span className="h-2.5 w-2.5 rounded-full bg-warning" />
        <span className="h-2.5 w-2.5 rounded-full bg-positive" />
      </div>
      {children}
    </div>
  );
}

export function DashboardPreview() {
  return (
    <WindowFrame label="Dashboard preview showing monthly spending, budget status, and category breakdown">
      <div className="grid min-h-80 grid-cols-[4.5rem_1fr] text-[10px] sm:grid-cols-[7rem_1fr] sm:text-xs">
        <div className="border-r border-border bg-surface-muted p-3">
          <p className="font-semibold text-foreground">Rumbo</p>
          <div className="mt-6 space-y-3 text-muted-foreground">
            <p className="font-medium text-primary">Overview</p>
            <p>Expenses</p>
            <p>Budgets</p>
            <p>Plans</p>
          </div>
        </div>
        <div className="p-4 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-semibold text-foreground">
                Good morning, Alex
              </p>
              <p className="mt-1 text-muted-foreground">Your August overview</p>
            </div>
            <span className="rounded-full bg-positive-muted px-2 py-1 font-medium text-positive">
              On track
            </span>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {[
              ["Spent", "$2,846"],
              ["Budget left", "$1,154"],
              ["Upcoming", "$312"],
            ].map(([label, value], index) => (
              <div
                key={label}
                className={`rounded-lg border border-border p-3 ${
                  index === 2 ? "hidden sm:block" : ""
                }`}
              >
                <p className="text-muted-foreground">{label}</p>
                <p className="mt-1 text-sm font-semibold text-foreground sm:text-base">
                  {value}
                </p>
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-lg border border-border p-4">
            <div className="flex items-center justify-between">
              <p className="font-medium text-foreground">
                Spending by category
              </p>
              <p className="text-muted-foreground">This month</p>
            </div>
            <div className="mt-4 space-y-3">
              {SPENDING.map((item) => (
                <div key={item.label}>
                  <div className="mb-1 flex justify-between text-muted-foreground">
                    <span>{item.label}</span>
                    <span>{item.amount}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-surface-muted">
                    <div
                      className={`h-1.5 rounded-full ${item.color}`}
                      style={{ width: item.width }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </WindowFrame>
  );
}

export function ExpensePreview() {
  return (
    <WindowFrame label="Expense tracking preview with categorized transactions">
      <div className="p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-foreground">
              Recent expenses
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Everything in one searchable view
            </p>
          </div>
          <span className="rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-foreground">
            Add expense
          </span>
        </div>
        <div className="mt-5 divide-y divide-border">
          {[
            ["Groceries", "Food", "Today", "$82.40"],
            ["Train pass", "Transport", "Aug 24", "$125.00"],
            ["Cloud storage", "Subscriptions", "Aug 22", "$11.99"],
          ].map(([name, category, date, amount]) => (
            <div
              key={name}
              className="grid grid-cols-[1fr_auto] gap-3 py-3 text-xs"
            >
              <div>
                <p className="font-medium text-foreground">
                  {name}
                </p>
                <p className="mt-1 text-muted-foreground">
                  {category} · {date}
                </p>
              </div>
              <p className="font-semibold tabular-nums text-foreground">
                {amount}
              </p>
            </div>
          ))}
        </div>
      </div>
    </WindowFrame>
  );
}

export function InstallmentPreview() {
  return (
    <WindowFrame label="Installment plan preview with payoff progress and upcoming payment">
      <div className="p-5">
        <p className="text-xs font-medium uppercase tracking-wider text-primary">
          Payoff plan
        </p>
        <div className="mt-2 flex items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-foreground">
              Laptop
            </p>
            <p className="mt-1 text-xs text-muted-foreground">6 of 12 payments made</p>
          </div>
          <p className="text-lg font-semibold text-foreground">
            50%
          </p>
        </div>
        <div className="mt-4 h-2 rounded-full bg-surface-muted">
          <div className="h-2 w-1/2 rounded-full bg-primary" />
        </div>
        <div className="mt-6 rounded-xl bg-surface-muted p-4">
          <div className="flex justify-between text-xs">
            <span className="text-muted-foreground">Next payment</span>
            <span className="font-medium text-foreground">
              Sep 1
            </span>
          </div>
          <div className="mt-3 flex justify-between text-xs">
            <span className="text-muted-foreground">Amount due</span>
            <span className="font-semibold text-foreground">
              $149.00
            </span>
          </div>
        </div>
      </div>
    </WindowFrame>
  );
}
