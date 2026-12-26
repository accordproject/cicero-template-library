import { IFood, IOutcome, IBill, ITemplateModel } from "./generated/org.accordproject.eatapples@0.2.0";
import { IMonetaryAmount, CurrencyCode } from './generated/org.accordproject.money@0.3.0';

type EatApplesResponse = {
    result: IOutcome;
    events: IBill[];
}

function monetary(doubleValue: number, currencyCode: CurrencyCode): IMonetaryAmount {
    return {
        $class: 'org.accordproject.money@0.3.0.MonetaryAmount',
        doubleValue,
        currencyCode,
    };
}

// @ts-ignore
class EatApplesLogic extends TemplateLogic<ITemplateModel> {
    // @ts-ignore now is passed by the runtime
    async trigger(data: ITemplateModel, request: IFood, _state: unknown, now: string): Promise<EatApplesResponse> {
        if (request.produce !== 'apple') {
            return {
                result: {
                    notice: "You're fired!",
                    $timestamp: now,
                    $class: 'org.accordproject.eatapples@0.2.0.Outcome'
                },
                events: []
            };
        }

        const bill: IBill = {
            $class: 'org.accordproject.eatapples@0.2.0.Bill',
            $timestamp: now,
            billTo: data.employee,
            amount: monetary(request.price.doubleValue * (1.0 + data.tax / 100.0), request.price.currencyCode)
        };

        return {
            result: {
                notice: 'Very healthy!',
                $timestamp: now,
                $class: 'org.accordproject.eatapples@0.2.0.Outcome'
            },
            events: [bill]
        };
    }
}

export default EatApplesLogic;
