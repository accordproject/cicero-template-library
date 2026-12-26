import { ILaunch, ITerminate, IPayout, ITemplateModel } from "./generated/org.accordproject.saft@0.2.0";

type SaftRequest = ILaunch | ITerminate;

type SaftResponse = {
    result: IPayout;
};

// @ts-ignore
class SaftLogic extends TemplateLogic<ITemplateModel> {
    // @ts-ignore now is passed by the runtime
    async trigger(data: ITemplateModel, request: SaftRequest, _state: unknown, now: string): Promise<SaftResponse> {
        if (request.$class === 'org.accordproject.saft@0.2.0.Launch') {
            return this.onLaunch(data, request as ILaunch, now);
        } else if (request.$class === 'org.accordproject.saft@0.2.0.Terminate') {
            return this.onTerminate(data, request as ITerminate, now);
        } else {
            throw new Error(`Unknown request type: ${(request as any).$class}`);
        }
    }

    private async onLaunch(data: ITemplateModel, request: ILaunch, now: string): Promise<SaftResponse> {
        return {
            result: {
                tokenAmount: 100.0,
                tokenAddress: data.purchaser,
                $timestamp: now,
                $class: 'org.accordproject.saft@0.2.0.Payout'
            }
        };
    }

    private async onTerminate(data: ITemplateModel, request: ITerminate, now: string): Promise<SaftResponse> {
        return {
            result: {
                tokenAmount: 9.0,
                tokenAddress: data.purchaser,
                $timestamp: now,
                $class: 'org.accordproject.saft@0.2.0.Payout'
            }
        };
    }
}

export default SaftLogic;
