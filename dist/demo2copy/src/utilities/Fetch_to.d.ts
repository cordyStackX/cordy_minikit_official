export default function Fetch_to(dir: string, payload?: Record<string, unknown>, headers?: Record<string, string>, retries?: number, // number of attempts
delay?: number): Promise<{
    success: boolean;
    data: any;
    message?: undefined;
} | {
    data?: undefined;
    success: boolean;
    message: any;
}>;
//# sourceMappingURL=Fetch_to.d.ts.map