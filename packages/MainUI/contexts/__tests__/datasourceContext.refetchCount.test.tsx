import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { DatasourceProvider, useDatasourceContext, useRefetchCount } from "../datasourceContext";

const wrapper = ({ children }: { children: ReactNode }) => <DatasourceProvider>{children}</DatasourceProvider>;
const TAB = "tab-1";
const OTHER_TAB = "tab-2";

describe("useRefetchCount", () => {
  it("is 0 outside a provider, without a tab and before any refetch", () => {
    expect(renderHook(() => useRefetchCount(TAB)).result.current).toBe(0);
    expect(renderHook(() => useRefetchCount(), { wrapper }).result.current).toBe(0);
    expect(renderHook(() => useRefetchCount(TAB), { wrapper }).result.current).toBe(0);
  });

  it("counts the ended refetches of each tab, also the failed ones", async () => {
    const { result } = renderHook(
      () => ({ one: useRefetchCount(TAB), two: useRefetchCount(OTHER_TAB), ctx: useDatasourceContext() }),
      { wrapper }
    );
    const refetch = jest.fn().mockResolvedValue(undefined);
    act(() => result.current.ctx.registerRefetchFunction(TAB, refetch));

    await act(() => result.current.ctx.refetchDatasource(TAB));
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(result.current.one).toBe(1);
    expect(result.current.two).toBe(0);

    refetch.mockRejectedValueOnce(new Error("network"));
    await act(() => result.current.ctx.refetchDatasource(TAB).catch(() => undefined));
    expect(result.current.one).toBe(2);
  });

  it("does not count a tab without a registered grid", async () => {
    const { result } = renderHook(() => ({ count: useRefetchCount(TAB), ctx: useDatasourceContext() }), { wrapper });
    await act(() => result.current.ctx.refetchDatasource(TAB));
    expect(result.current.count).toBe(0);
  });
});
