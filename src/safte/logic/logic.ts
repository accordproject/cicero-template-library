import {
    ITokenSale,
    ITokenShare,
    IEquityFinancing,
    IEquityShare,
    IDissolutionEvent,
    IPayOut,
    ITemplateModel
} from "./generated/org.accordproject.safte@0.2.0";

type SafteRequest = ITokenSale | IEquityFinancing | IDissolutionEvent;
type SafteResponseResult = ITokenShare | IEquityShare | IPayOut;

type SafteResponse = {
    result: SafteResponseResult;
};

// @ts-ignore
class SafteLogic extends TemplateLogic<ITemplateModel> {
    // @ts-ignore now is passed by the runtime
    async trigger(data: ITemplateModel, request: SafteRequest, _state: unknown, now: string): Promise<SafteResponse> {
        if (request.$class === 'org.accordproject.safte@0.2.0.TokenSale') {
            return this.tokenSale(data, request as ITokenSale, now);
        } else if (request.$class === 'org.accordproject.safte@0.2.0.EquityFinancing') {
            return this.equityFinancing(data, request as IEquityFinancing, now);
        } else if (request.$class === 'org.accordproject.safte@0.2.0.DissolutionEvent') {
            return this.dissolutionEvent(data, request as IDissolutionEvent, now);
        } else {
            throw new Error(`Unknown request type: ${(request as any).$class}`);
        }
    }

    private async tokenSale(data: ITemplateModel, request: ITokenSale, now: string): Promise<SafteResponse> {
        const discountRate = (100.0 - data.discount) / 100.0;
        const discountPrice = request.tokenPrice.doubleValue * discountRate;
        const tokenAmount = data.purchaseAmount.doubleValue / discountPrice;

        return {
            result: {
                tokenAmount,
                $timestamp: now,
                $class: 'org.accordproject.safte@0.2.0.TokenShare'
            }
        };
    }

    private async equityFinancing(data: ITemplateModel, request: IEquityFinancing, now: string): Promise<SafteResponse> {
        const discountRate = (100.0 - data.discount) / 100.0;
        const discountPrice = request.sharePrice.doubleValue * discountRate;
        const equityAmount = data.purchaseAmount.doubleValue / discountPrice;

        return {
            result: {
                equityAmount: {
                    $class: 'org.accordproject.money@0.3.0.MonetaryAmount',
                    doubleValue: equityAmount,
                    currencyCode: data.purchaseAmount.currencyCode,
                },
                $timestamp: now,
                $class: 'org.accordproject.safte@0.2.0.EquityShare'
            }
        };
    }

    private async dissolutionEvent(data: ITemplateModel, request: IDissolutionEvent, now: string): Promise<SafteResponse> {
        return {
            result: {
                amount: data.purchaseAmount,
                $timestamp: now,
                $class: 'org.accordproject.safte@0.2.0.PayOut'
            }
        };
    }
}

export default SafteLogic;
